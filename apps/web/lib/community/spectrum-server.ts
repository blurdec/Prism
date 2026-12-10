import 'server-only'
import type { DashboardConfig } from '@/lib/dashboard/config'
import { database } from '@/lib/dashboard/database'
import { isSnowflake } from '@/types/discord'
import { spectrum, spectrumKinds, type SpectrumKind } from './activity'
import { spectrumChanges } from './activity'
export { spectrumChanges }
import { readGuildSpectrum } from './activity-server'
import { changeRoles, type Runtime } from './runtime'
import { isRecord } from './settings'

const timeout = () => AbortSignal.timeout(5000)
const changesPerRun = 20

export type SpectrumSettings = { enabled: boolean; roles: Partial<Record<SpectrumKind, string>> }
export type SpectrumReport = SpectrumSettings & { lastError: string | null }

export function parseSpectrumSettings(value: unknown): SpectrumSettings | null {
  if (!isRecord(value) || typeof value.enabled !== 'boolean' || !isRecord(value.roles)) return null
  const roles: Partial<Record<SpectrumKind, string>> = {}
  for (const [kind, id] of Object.entries(value.roles)) {
    if (!spectrumKinds.some(item => item === kind)) return null
    if (id === null || id === '') continue
    if (!isSnowflake(id)) return null
    roles[kind as SpectrumKind] = id
  }
  if (new Set(Object.values(roles)).size !== Object.values(roles).length) return null
  if (value.enabled && !Object.keys(roles).length) return null
  return { enabled: value.enabled, roles }
}

export async function readSpectrumSettings(config: DashboardConfig, guildId: string): Promise<SpectrumReport> {
  const [row] = await database(config)<{ enabled: boolean; roles: unknown; lastError: string | null }[]>`
    select enabled, roles, last_error as "lastError" from prism_community.spectrum_settings where guild_id = ${guildId}
  `.signal(timeout())
  const parsed = row ? parseSpectrumSettings({ enabled: false, roles: row.roles }) : null
  return { enabled: row?.enabled ?? false, roles: parsed?.roles ?? {}, lastError: row?.lastError ?? null }
}

export async function saveSpectrumSettings(config: DashboardConfig, guildId: string, guildName: string, settings: SpectrumSettings) {
  const sql = database(config)
  await sql`
    with guild as (insert into prism.guilds (guild_id, name) values (${guildId}, ${guildName.slice(0, 100) || guildId}) on conflict (guild_id) do nothing)
    insert into prism_community.spectrum_settings (guild_id, enabled, roles, next_run_at)
    values (${guildId}, ${settings.enabled}, ${sql.json(settings.roles)}::jsonb, now())
    on conflict (guild_id) do update set enabled = excluded.enabled, roles = excluded.roles, next_run_at = now(), last_error = null
  `.signal(timeout())
}

/** Members whose main colour changed since the last run: the role to add and the one to take away. */
/**
 * Scheduler job: once a day per server, gives each active member the role of their main colour and takes away
 * the previous one. Only members whose colour moved are touched, a few per run, because Discord limits role changes.
 */
export async function runSpectrumRoles(rt: Runtime) {
  const sql = database(rt.config)
  const due = await sql<{ guildId: string; roles: unknown; lease: string }[]>`
    with due as (
      select guild_id from prism_community.spectrum_settings
      where enabled and next_run_at <= now() and (lease_until is null or lease_until <= now())
      order by next_run_at limit 2 for update skip locked
    )
    update prism_community.spectrum_settings s set lease_until = now() + interval '50 seconds' from due where s.guild_id = due.guild_id
    returning s.guild_id as "guildId", s.roles, s.lease_until::text as lease
  `.signal(timeout())
  let changed = 0
  for (const row of due) {
    let error: string | null = null
    let remaining = 0
    try {
      const roles = parseSpectrumSettings({ enabled: false, roles: row.roles })?.roles ?? {}
      const totals = await readGuildSpectrum(rt.config, row.guildId)
      const current = new Map([...totals].map(([userId, value]) => [userId, spectrum(value).dominant]))
      const stored = await sql<{ userId: string; kind: string }[]>`
        select user_id as "userId", kind from prism_community.spectrum_members where guild_id = ${row.guildId}
      `.signal(timeout())
      const previous = new Map(stored.map(item => [item.userId, item.kind]))
      // Members who went quiet for 30 days lose their colour too.
      for (const userId of previous.keys()) if (!current.has(userId)) current.set(userId, null)
      const changes = spectrumChanges(roles, current, previous)
      remaining = Math.max(0, changes.length - changesPerRun)
      for (const change of changes.slice(0, changesPerRun)) {
        const problem = await changeRoles(rt, row.guildId, change.userId, change.add, change.remove, 'Prism Spectrum colour').catch(() => 'failed')
        if (problem) error = problem.slice(0, 300)
        if (change.kind) {
          await sql`insert into prism_community.spectrum_members (guild_id, user_id, kind) values (${row.guildId}, ${change.userId}, ${change.kind})
            on conflict (guild_id, user_id) do update set kind = excluded.kind`.signal(timeout())
        } else {
          await sql`delete from prism_community.spectrum_members where guild_id = ${row.guildId} and user_id = ${change.userId}`.signal(timeout())
        }
        changed++
      }
    } catch {
      error = 'Prism could not update Spectrum roles.'
    }
    await sql`
      update prism_community.spectrum_settings set last_error = ${error}, lease_until = null,
        next_run_at = now() + case when ${remaining > 0} then interval '2 minutes' else interval '1 day' end
      where guild_id = ${row.guildId} and lease_until = ${row.lease}::timestamptz
    `.signal(timeout())
  }
  return changed
}

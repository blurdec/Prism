import 'server-only'
import type { DashboardConfig } from '@/lib/dashboard/config'
import { database } from '@/lib/dashboard/database'
import type { SetupOptions } from './plan'

export type RunStatus = 'running' | 'stopped' | 'completed' | 'cancelled'
export type ItemState = 'pending' | 'in_progress' | 'done' | 'failed' | 'skipped'
export type RunItem = {
  key: string; position: number; kind: string; parentKey: string | null; plannedName: string; plainName: string
  action: 'create' | 'reuse' | 'skip'; details: { discordType?: number | null; readOnly?: boolean; color?: string | null; permissions?: string[]; existingId?: string | null }
  status: ItemState; discordId: string | null; actualName: string | null; error: string | null
}
export type Run = { id: string; guildId: string; actorId: string; templateId: string; options: SetupOptions; fingerprint: string; status: RunStatus; createdAt: string; items: RunItem[] }

type RunRow = { id: string; guild_id: string; actor_id: string; template_id: string; options: SetupOptions; fingerprint: string; status: RunStatus; created_at: Date }
type ItemRow = { item_key: string; position: number; kind: string; parent_key: string | null; planned_name: string; plain_name: string; action: RunItem['action']
  details: RunItem['details']; status: ItemState; discord_id: string | null; actual_name: string | null; error: string | null }

const timeout = () => AbortSignal.timeout(4_000)

function toItem(row: ItemRow): RunItem {
  return { key: row.item_key, position: row.position, kind: row.kind, parentKey: row.parent_key, plannedName: row.planned_name, plainName: row.plain_name,
    action: row.action, details: row.details ?? {}, status: row.status, discordId: row.discord_id, actualName: row.actual_name, error: row.error }
}

async function withItems(config: DashboardConfig, row: RunRow | undefined): Promise<Run | null> {
  if (!row) return null
  const sql = database(config)
  const items = await sql<ItemRow[]>`
    select item_key, position, kind, parent_key, planned_name, plain_name, action, details, status, discord_id, actual_name, error
    from prism_dashboard.server_setup_items where run_id = ${row.id} order by position
  `.signal(timeout())
  return { id: row.id, guildId: row.guild_id, actorId: row.actor_id, templateId: row.template_id, options: row.options, fingerprint: row.fingerprint,
    status: row.status, createdAt: new Date(row.created_at).toISOString(), items: items.map(toItem) }
}

// The unfinished run if there is one, otherwise the most recent run for this server.
export async function readLatestRun(config: DashboardConfig, guildId: string) {
  const sql = database(config)
  const [row] = await sql<RunRow[]>`
    select id, guild_id, actor_id, template_id, options, fingerprint, status, created_at from prism_dashboard.server_setup_runs
    where guild_id = ${guildId} order by (status in ('running', 'stopped')) desc, created_at desc limit 1
  `.signal(timeout())
  return withItems(config, row)
}

export async function readRun(config: DashboardConfig, guildId: string, runId: string) {
  const sql = database(config)
  const [row] = await sql<RunRow[]>`
    select id, guild_id, actor_id, template_id, options, fingerprint, status, created_at from prism_dashboard.server_setup_runs
    where id = ${runId} and guild_id = ${guildId}
  `.signal(timeout())
  return withItems(config, row)
}

// Returns false when another run is still unfinished for this server.
export async function createRun(config: DashboardConfig, run: { id: string; guildId: string; actorId: string; options: SetupOptions; fingerprint: string },
  items: Omit<RunItem, 'status' | 'discordId' | 'actualName' | 'error'>[]) {
  const sql = database(config)
  try {
    await sql.begin(async transaction => {
      await transaction`
        insert into prism_dashboard.server_setup_runs (id, guild_id, actor_id, template_id, options, fingerprint, status)
        values (${run.id}, ${run.guildId}, ${run.actorId}, ${run.options.templateId}, ${sql.json(run.options as never)}::jsonb, ${run.fingerprint}, 'running')
      `
      for (const item of items) {
        await transaction`
          insert into prism_dashboard.server_setup_items (run_id, item_key, position, kind, parent_key, planned_name, plain_name, action, details, status, discord_id)
          values (${run.id}, ${item.key}, ${item.position}, ${item.kind}, ${item.parentKey}, ${item.plannedName}, ${item.plainName}, ${item.action},
            ${sql.json(item.details as never)}::jsonb, ${item.action === 'skip' ? 'skipped' : 'pending'}, ${item.action === 'reuse' ? item.details.existingId ?? null : null})
        `
      }
    })
    return true
  } catch (error) {
    if (typeof error === 'object' && error && 'code' in error && error.code === '23505') return false
    throw error
  }
}

// Claims a run for one batch so two requests never process the same run at the same time.
export async function leaseRun(config: DashboardConfig, guildId: string, runId: string) {
  const sql = database(config)
  const [row] = await sql<{ id: string }[]>`
    update prism_dashboard.server_setup_runs set lease_until = now() + interval '45 seconds', status = 'running', updated_at = now()
    where id = ${runId} and guild_id = ${guildId} and status in ('running', 'stopped') and (lease_until is null or lease_until < now())
    returning id
  `.signal(timeout())
  return !!row
}

export async function releaseRun(config: DashboardConfig, runId: string, status: RunStatus) {
  const sql = database(config)
  await sql`update prism_dashboard.server_setup_runs set lease_until = null, status = ${status}, updated_at = now() where id = ${runId}`.signal(timeout())
}

export async function updateItem(config: DashboardConfig, runId: string, key: string,
  patch: { status: ItemState; discordId?: string | null; actualName?: string | null; error?: string | null }) {
  const sql = database(config)
  await sql`
    update prism_dashboard.server_setup_items set status = ${patch.status},
      discord_id = coalesce(${patch.discordId ?? null}, discord_id), actual_name = coalesce(${patch.actualName?.slice(0, 100) ?? null}, actual_name),
      error = ${patch.error?.slice(0, 200) ?? null}, updated_at = now()
    where run_id = ${runId} and item_key = ${key}
  `.signal(timeout())
}

// Cancels what is left. Nothing already created in Discord is removed.
export async function cancelRun(config: DashboardConfig, guildId: string, runId: string) {
  const sql = database(config)
  return sql.begin(async transaction => {
    const [row] = await transaction<{ id: string }[]>`
      update prism_dashboard.server_setup_runs set status = 'cancelled', lease_until = null, updated_at = now()
      where id = ${runId} and guild_id = ${guildId} and status in ('running', 'stopped') and (lease_until is null or lease_until < now())
      returning id
    `
    if (!row) return false
    await transaction`
      update prism_dashboard.server_setup_items set status = 'skipped', updated_at = now()
      where run_id = ${runId} and status in ('pending', 'failed')
    `
    return true
  })
}

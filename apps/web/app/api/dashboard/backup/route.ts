import type { NextRequest } from 'next/server'
import { syncGuildCommands, desiredGuildCommands } from '@/lib/community/commands'
import { readCommunity } from '@/lib/community/settings'
import { database } from '@/lib/dashboard/database'
import { backupMaxBytes, buildBackup, planRestore } from '@/lib/dashboard/backup'
import type { Greeting } from '@/lib/greetings/template'
import { createSettingsRateLimiter } from '@/lib/dashboard/settings-request'
import { discordRead } from '@/lib/notifications/discord'
import { recordAudit } from '@/lib/safety/database'
import { authorize, fail, json } from '@/lib/safety/request'

export const runtime = 'nodejs'
export const maxDuration = 30
const reads = createSettingsRateLimiter(10, 60_000, 1024)
const writes = createSettingsRateLimiter(3, 60_000, 1024)

// Export: GET ?guildId=… returns the stored settings as a JSON file. Manage Server only.
export async function GET(request: NextRequest) {
  const auth = await authorize(request, false, reads)
  if (auth instanceof Response) return auth
  if (auth.access !== 'admin') return fail(403, 'You need Manage Server to export settings.')
  try {
    const sql = database(auth.config)
    const [[row], greetings] = await Promise.all([
      sql<{ settings_json: unknown }[]>`select settings_json from prism.guilds where guild_id = ${auth.guildId}`.signal(AbortSignal.timeout(3_000)),
      sql<{ settings: unknown }[]>`select settings from prism_greetings.rules where guild_id = ${auth.guildId} order by kind`.signal(AbortSignal.timeout(3_000)),
    ])
    const backup = buildBackup(auth.guildId, row?.settings_json ?? {}, new Date(), greetings.map(item => item.settings))
    return new Response(JSON.stringify(backup, null, 2), { headers: {
      'Content-Type': 'application/json', 'Cache-Control': 'no-store',
      'Content-Disposition': `attachment; filename="prism-settings-${auth.guildId}-${backup.exportedAt.slice(0, 10)}.json"`,
    } })
  } catch {
    return fail(503, 'Could not read the settings. Try again.')
  }
}

// Restore: POST { guildId, changes: <backup file> }. Valid modules whose roles and channels exist here are saved together.
export async function POST(request: NextRequest) {
  const auth = await authorize(request, true, writes, backupMaxBytes + 1024,
    changes => planRestore(changes, '0', new Set()) ? null : 'This is not a Prism settings backup.')
  if (auth instanceof Response) return auth
  if (auth.access !== 'admin') return fail(403, 'You need Manage Server to restore settings.')
  const { config, bot, guildId, guildName, viewer } = auth
  try {
    const [roles, channels] = await Promise.all([discordRead(bot, `/guilds/${guildId}/roles`), discordRead(bot, `/guilds/${guildId}/channels`)])
    if (!Array.isArray(roles) || !Array.isArray(channels)) return fail(403, 'Add Prism to this server, then refresh.')
    const known = new Set([...roles, ...channels].map(item => (item as { id?: unknown }).id).filter((id): id is string => typeof id === 'string'))
    const plan = planRestore(auth.changes, guildId, known)!
    const modules = Object.keys(plan.apply)
    if (!modules.length) return json({ restored: [], skipped: plan.skipped, notice: null })
    const { greetings, ...settings } = plan.apply as typeof plan.apply & { greetings?: Greeting[] }
    const sql = database(config)
    // One transaction: the settings and the greeting messages are restored together or not at all.
    const saved = await sql.begin(async tx => {
      await tx`set local statement_timeout = '3s'`
      const [row] = await tx<{ settings_json: unknown }[]>`
        insert into prism.guilds (guild_id, name, settings_json) values (${guildId}, ${guildName.slice(0, 100)}, ${tx.json(settings as never)}::jsonb)
        on conflict (guild_id) do update set settings_json = prism.guilds.settings_json || excluded.settings_json
        returning settings_json
      `
      for (const rule of greetings ?? []) await tx`
        insert into prism_greetings.rules (guild_id, kind, settings) values (${guildId}, ${rule.kind}, ${tx.json(rule as never)})
        on conflict (guild_id, kind) do update set settings = excluded.settings
      `
      return row
    })
    await recordAudit(config, guildId, guildName, { actorId: viewer.id, eventType: 'settings.restore', details: { modules, skipped: plan.skipped.map(item => item.module) } })
      .catch(() => {})
    // Slash commands follow the restored modules (moderation, levels, shards and so on).
    const notice = await syncGuildCommands(bot, guildId, desiredGuildCommands(readCommunity(saved?.settings_json)))
      .catch(() => 'Restored, but Prism could not update the server’s slash commands. Save any module to retry.')
    return json({ restored: modules, skipped: plan.skipped, notice })
  } catch {
    return fail(502, 'Could not confirm the restore. Restoring the same file again is safe.')
  }
}

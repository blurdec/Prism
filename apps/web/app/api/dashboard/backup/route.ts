import type { NextRequest } from 'next/server'
import { syncGuildCommands, desiredGuildCommands } from '@/lib/community/commands'
import { readCommunity } from '@/lib/community/settings'
import { database } from '@/lib/dashboard/database'
import { backupMaxBytes, buildBackup, planRestore, type LiveAlertBackup } from '@/lib/dashboard/backup'
import { notificationAccountLimit } from '@/lib/notifications/platforms'
import type { Greeting } from '@/lib/greetings/template'
import { createSettingsRateLimiter } from '@/lib/dashboard/settings-request'
import { discordRead } from '@/lib/notifications/discord'
import { recordAudit } from '@/lib/safety/database'
import { authorize, fail, json } from '@/lib/safety/request'
import { discordFailureResponse } from '@/lib/dashboard/discord'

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
    const [[row], greetings, twitch, external] = await Promise.all([
      sql<{ settings_json: unknown }[]>`select settings_json from prism.guilds where guild_id = ${auth.guildId}`.signal(AbortSignal.timeout(3_000)),
      sql<{ settings: unknown }[]>`select settings from prism_greetings.rules where guild_id = ${auth.guildId} order by kind`.signal(AbortSignal.timeout(3_000)),
      sql<LiveAlertBackup[]>`
        select 'twitch' as platform, twitch_login as source, channel_id as "channelId", template, false as uploads, broadcaster_id as "broadcasterId"
        from prism_notifications.twitch_rules where guild_id = ${auth.guildId} order by twitch_login`.signal(AbortSignal.timeout(3_000)),
      sql<LiveAlertBackup[]>`
        select platform, source, channel_id as "channelId", template, uploads, null as "broadcasterId"
        from prism_notifications.external_rules where guild_id = ${auth.guildId} order by platform, source`.signal(AbortSignal.timeout(3_000)),
    ])
    const backup = buildBackup(auth.guildId, row?.settings_json ?? {}, new Date(), greetings.map(item => item.settings), [...twitch, ...external])
    return new Response(JSON.stringify(backup, null, 2), { headers: {
      'Content-Type': 'application/json', 'Cache-Control': 'no-store',
      'Content-Disposition': `attachment; filename="prism-settings-${auth.guildId}-${backup.exportedAt.slice(0, 10)}.json"`,
    } })
  } catch (error) {
    return discordFailureResponse(error) ?? fail(503, 'Could not read the settings. Try again.')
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
    if (!Array.isArray(roles) || !Array.isArray(channels)) return fail(403, 'Prism can’t see this server. Add Prism (or re-add it if it was removed), then refresh.')
    const known = new Set([...roles, ...channels].map(item => (item as { id?: unknown }).id).filter((id): id is string => typeof id === 'string'))
    const plan = planRestore(auth.changes, guildId, known)!
    const modules = Object.keys(plan.apply)
    if (!modules.length) return json({ restored: [], skipped: plan.skipped, notice: null })
    const { greetings, liveAlerts, ...settings } = plan.apply as typeof plan.apply & { greetings?: Greeting[]; liveAlerts?: LiveAlertBackup[] }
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
      // Live alerts are added paused and never replace an account this server already has, so restoring twice is safe.
      let added = 0
      for (const alert of liveAlerts ?? []) {
        const inserted = alert.platform === 'twitch'
          ? await tx`
            insert into prism_notifications.twitch_rules (guild_id, channel_id, broadcaster_id, twitch_login, enabled, template)
            select ${guildId}, ${alert.channelId}, ${alert.broadcasterId!}, ${alert.source}, false, ${tx.json(alert.template as never)}::jsonb
            where (select count(*) from prism_notifications.twitch_rules where guild_id = ${guildId}) < ${notificationAccountLimit}
            on conflict do nothing returning 1`
          : await tx`
            insert into prism_notifications.external_rules (guild_id, platform, source, channel_id, enabled, template, uploads)
            select ${guildId}, ${alert.platform}, ${alert.source}, ${alert.channelId}, false, ${tx.json(alert.template as never)}::jsonb, ${alert.uploads}
            where (select count(*) from prism_notifications.external_rules where guild_id = ${guildId} and platform = ${alert.platform}) < ${notificationAccountLimit}
            on conflict do nothing returning 1`
        added += inserted.length
      }
      return { row, added }
    })
    const live = liveAlerts ? { added: saved.added, notAdded: liveAlerts.length - saved.added } : null
    await recordAudit(config, guildId, guildName, { actorId: viewer.id, eventType: 'settings.restore',
      details: { modules, skipped: plan.skipped.map(item => item.module), ...(live ? { liveAlertsAdded: live.added, liveAlertsNotAdded: live.notAdded } : {}) } })
      .catch(() => {})
    // Slash commands follow the restored modules (moderation, levels, shards and so on).
    const commands = await syncGuildCommands(bot, guildId, desiredGuildCommands(readCommunity(saved.row?.settings_json)))
      .catch(() => 'Restored, but Prism could not update the server’s slash commands. Save any module to retry.')
    const liveNotice = live && `Live alerts: ${live.added} account${live.added === 1 ? '' : 's'} added, paused. Turn each one on in Live alerts.`
      + (live.notAdded ? ` ${live.notAdded} not added because this server already has that account or the platform’s limit of ${notificationAccountLimit}.` : '')
    const notice = [liveNotice, commands].filter(Boolean).join(' ') || null
    return json({ restored: modules, skipped: plan.skipped, notice, liveAlerts: live })
  } catch {
    return fail(502, 'Could not confirm the restore. Restoring the same file again is safe.')
  }
}

import 'server-only'
import type { DashboardConfig } from '@/lib/dashboard/config'
import { database } from '@/lib/dashboard/database'
import { permissionBits as p } from '@/lib/discord/permissions'
import { discordRead, readChannelPermissionContext, channelPermissions, type DiscordBotConfig } from '@/lib/notifications/discord'
import { isRecord } from '@/lib/notifications/template'
import { nonceFor } from '@/lib/safety/engine'
import { isSnowflake } from '@/types/discord'
import { defaultHoneypot, honeypotAlert, privateHoneypotChannel, type HoneypotReport, type HoneypotSettings } from './honeypot'
import type { MessageEvent, Runtime } from './runtime'

const timeout = () => AbortSignal.timeout(4000)

function parseChannel(value: unknown, guildId: string, allowImpliedGuild = false) {
  if (!isRecord(value) || (value.guild_id !== guildId && !(allowImpliedGuild && value.guild_id === undefined))
    || value.type !== 0 || !isSnowflake(value.id) || !Array.isArray(value.permission_overwrites) || typeof value.name !== 'string') return null
  return { id: value.id, name: value.name, overwrites: value.permission_overwrites as unknown[] }
}

export async function honeypotChannels(bot: DiscordBotConfig, guildId: string, viewerId: string) {
  const [context, rawChannels] = await Promise.all([
    readChannelPermissionContext(bot, guildId, viewerId),
    discordRead(bot, '/guilds/' + guildId + '/channels'),
  ])
  if (!context || !Array.isArray(rawChannels)) return null
  const visible: { id: string; name: string }[] = []
  const privateAlerts: { id: string; name: string }[] = []
  for (const raw of rawChannels) {
    const channel = parseChannel(raw, guildId, true)
    if (!channel) continue
    const { id, name, overwrites } = channel
    const viewerCanView = viewerId === context.ownerId
      || (channelPermissions(guildId, viewerId, context.viewerRoles, context.roles, overwrites) & p.VIEW_CHANNEL) !== 0n
    const permissions = channelPermissions(guildId, bot.discordBotId, context.botRoles, context.roles, overwrites)
    if (!viewerCanView || (permissions & p.VIEW_CHANNEL) === 0n) continue
    visible.push({ id, name })
    if ((permissions & p.SEND_MESSAGES) !== 0n && privateHoneypotChannel(guildId, context.roles, overwrites)) privateAlerts.push({ id, name })
  }
  return { visible, privateAlerts }
}

export async function readHoneypot(config: DashboardConfig, guildId: string) {
  const [row] = await database(config)<HoneypotReport[]>`
    select enabled, watch_channel_id as "watchChannelId", alert_channel_id as "alertChannelId",
      last_alert_at as "lastAlertAt", last_error as "lastError"
    from prism_community.honeypot_settings where guild_id = ${guildId}
  `.signal(timeout())
  return row ?? defaultHoneypot
}

export async function saveHoneypot(config: DashboardConfig, guildId: string, guildName: string, settings: HoneypotSettings) {
  const sql = database(config)
  const [row] = await sql`
    with guild as (
      insert into prism.guilds (guild_id, name)
      values (${guildId}, ${guildName.slice(0, 100) || guildId}) on conflict (guild_id) do nothing
    )
    insert into prism_community.honeypot_settings (guild_id, enabled, watch_channel_id, alert_channel_id)
    values (${guildId}, ${settings.enabled}, ${settings.watchChannelId}, ${settings.alertChannelId})
    on conflict (guild_id) do update
    set enabled = excluded.enabled, watch_channel_id = excluded.watch_channel_id, alert_channel_id = excluded.alert_channel_id,
      last_error = null
    where prism_community.honeypot_settings.lease_until is null or prism_community.honeypot_settings.lease_until <= now()
    returning guild_id
  `.signal(timeout())
  return !!row
}

export async function alertHoneypot(rt: Runtime, guildId: string, event: MessageEvent) {
  const sql = database(rt.config)
  const [claim] = await sql<{ alertChannelId: string }[]>`
    update prism_community.honeypot_settings
    set last_message_id = ${event.id}::numeric, next_alert_at = now() + interval '1 minute', lease_until = now() + interval '15 seconds'
    where guild_id = ${guildId} and enabled and watch_channel_id = ${event.channelId}
      and next_alert_at <= now() and (last_message_id is null or last_message_id < ${event.id}::numeric)
    returning alert_channel_id as "alertChannelId"
  `.signal(timeout())
  if (!claim) return

  let error: string | null = null
  try {
    const path = '/channels/' + claim.alertChannelId
    const [channelResponse, rolesResponse] = await Promise.all([
      rt.discord(path), rt.discord('/guilds/' + guildId + '/roles'),
    ])
    const decode = async (response: Response) => {
      if (response.ok) return response.json() as Promise<unknown>
      await response.body?.cancel().catch(() => {})
      return null
    }
    const [rawChannel, roles] = await Promise.all([decode(channelResponse), decode(rolesResponse)])
    const channel = parseChannel(rawChannel, guildId)
    if (!channel || channel.id !== claim.alertChannelId || !Array.isArray(roles) || !privateHoneypotChannel(guildId, roles, channel.overwrites)) {
      error = 'The alert channel is unavailable or visible to everyone.'
    } else {
      const response = await rt.discord(path + '/messages', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(honeypotAlert(guildId, event.channelId, event.id, nonceFor(guildId, 'honeypot', event.id))),
      })
      await response.body?.cancel().catch(() => {})
      if (!response.ok) error = 'Discord rejected the alert. Check Prism’s permissions in the alert channel.'
    }
  } catch {
    error = 'Could not confirm alert delivery.'
  }
  await sql`
    update prism_community.honeypot_settings set lease_until = null, last_error = ${error},
      last_alert_at = case when ${error}::text is null then now() else last_alert_at end
    where guild_id = ${guildId} and last_message_id = ${event.id}::numeric
  `.signal(timeout())
}

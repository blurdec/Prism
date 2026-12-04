import type { NextRequest } from 'next/server'
import { createSettingsRateLimiter } from '@/lib/dashboard/settings-request'
import { permissionBits as p } from '@/lib/discord/permissions'
import { discordFetch, listVisibleGuildChannels } from '@/lib/notifications/discord'
import { authorize, fail, has, json, readGuildContext } from '@/lib/safety/request'
import { isRecord } from '@/lib/notifications/template'
import * as db from '@/lib/community/database'
import { relayConfigured } from '@/lib/community/request'
import { parseCommunityChange, toolLimits } from '@/lib/community/settings'
import { parseSlowmode, slowmodeValues } from '@/lib/community/tool-requests'
import { saveToolModule, settingsOrDefault } from '@/lib/community/tool-routes'

export const runtime = 'nodejs'
export const maxDuration = 30
const reads = createSettingsRateLimiter(30, 60_000, 1024)
const writes = createSettingsRateLimiter(10, 60_000, 1024)
const textTypes = [0, 5]

export async function GET(request: NextRequest) {
  const auth = await authorize(request, false, reads, 4096, undefined, 'autoDelete')
  if (auth instanceof Response) return auth
  const { config, bot, guildId, viewer } = auth
  try {
    const [context, channels, settings, raw] = await Promise.all([
      readGuildContext(bot, guildId, viewer.id), listVisibleGuildChannels(bot, guildId, viewer.id), db.readCommunitySettings(config, guildId).catch(() => undefined),
      discordFetch(bot, `/guilds/${guildId}/channels`).then(response => response.ok ? response.json() : null).catch(() => null) as Promise<unknown>,
    ])
    if (!context || !channels) return fail(403, 'Add Prism to this server, then refresh.')
    // Current slowmode per channel, read from the same Discord channel list.
    const slowmode = new Map(Array.isArray(raw) ? raw.flatMap(item => isRecord(item) && typeof item.id === 'string' && typeof item.rate_limit_per_user === 'number'
      ? [[item.id, item.rate_limit_per_user] as const] : []) : [])
    return json({
      settings: settingsOrDefault(settings).autoDelete, databaseAvailable: settings !== undefined, relayConfigured: relayConfigured(),
      channels: channels.filter(channel => textTypes.includes(channel.type)).map(({ id, name, type, parentId }) => ({ id, name, type, parentId, slowmode: slowmode.get(id) ?? 0 })),
      slowmodeValues, limits: { rules: toolLimits.autoDeleteRules, minutes: toolLimits.autoDeleteMinutes },
      permissions: {
        manageMessages: { you: context.owner || has(context.viewerBits, p.MANAGE_MESSAGES), prism: has(context.botBits, p.MANAGE_MESSAGES) },
        manageChannels: { you: context.owner || has(context.viewerBits, p.MANAGE_CHANNELS), prism: has(context.botBits, p.MANAGE_CHANNELS) },
      },
    })
  } catch {
    return fail(502, 'Could not reach Discord or the settings database. Try again.')
  }
}

export async function PATCH(request: NextRequest) {
  const auth = await authorize(request, true, writes, 4096,
    changes => parseCommunityChange(changes, 'autoDelete') ? null : 'Check the auto delete rules and their limits.', 'autoDelete')
  if (auth instanceof Response) return auth
  const change = parseCommunityChange(auth.changes, 'autoDelete')
  if (!change || change.module !== 'autoDelete') return fail(400, 'Check the auto delete rules and their limits.')
  const { bot, guildId, viewer } = auth
  try {
    if (change.settings.rules.length) {
      const [context, channels] = await Promise.all([readGuildContext(bot, guildId, viewer.id), listVisibleGuildChannels(bot, guildId, viewer.id)])
      if (!context || !channels) return fail(403, 'Add Prism to this server, then refresh.')
      if (!(context.owner || has(context.viewerBits, p.MANAGE_MESSAGES)) || !has(context.botBits, p.MANAGE_MESSAGES | p.READ_MESSAGE_HISTORY))
        return fail(403, 'Your account needs Manage Messages, and Prism needs Manage Messages and Read Message History.')
      if (!change.settings.rules.every(rule => channels.some(channel => channel.id === rule.channelId && textTypes.includes(channel.type))))
        return fail(400, 'Choose text channels that you and Prism can see.')
    }
    await saveToolModule(auth, change, false)
    return json({ settings: change.settings })
  } catch {
    return fail(502, 'Could not reach Discord or the settings database. Try again.')
  }
}

// Sets a channel's slowmode through Discord.
export async function POST(request: NextRequest) {
  const auth = await authorize(request, true, writes, 512, changes => parseSlowmode(changes) ? null : 'Choose a channel and a slowmode value.', 'autoDelete')
  if (auth instanceof Response) return auth
  const slowmode = parseSlowmode(auth.changes)
  if (!slowmode) return fail(400, 'Choose a channel and a slowmode value.')
  const { config, bot, guildId, guildName, viewer } = auth
  try {
    const [context, channels] = await Promise.all([readGuildContext(bot, guildId, viewer.id), listVisibleGuildChannels(bot, guildId, viewer.id)])
    if (!context || !channels) return fail(403, 'Add Prism to this server, then refresh.')
    if (!(context.owner || has(context.viewerBits, p.MANAGE_CHANNELS)) || !has(context.botBits, p.MANAGE_CHANNELS))
      return fail(403, 'Your account and Prism both need Manage Channels to change slowmode.')
    if (!channels.some(channel => channel.id === slowmode.channelId && textTypes.includes(channel.type))) return fail(400, 'Choose a text channel you and Prism can see.')
    const response = await discordFetch(bot, `/channels/${slowmode.channelId}`, {
      method: 'PATCH', headers: { 'Content-Type': 'application/json', 'X-Audit-Log-Reason': encodeURIComponent('Prism slowmode by ' + viewer.id) },
      body: JSON.stringify({ rate_limit_per_user: slowmode.seconds }),
    })
    await response.body?.cancel().catch(() => {})
    if (!response.ok) return fail(response.status === 403 ? 403 : 502, 'Discord did not accept the slowmode change.')
    await db.audit(config, guildId, guildName, viewer.id, 'channel.slowmode', { channelId: slowmode.channelId, seconds: slowmode.seconds }).catch(() => {})
    return json(slowmode)
  } catch {
    return fail(502, 'Could not reach Discord. Try again.')
  }
}

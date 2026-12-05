import { Events, type Client } from 'discord.js'
import { log } from './log.js'
import { RateWindows } from './member-relay.js'

const record = (value: unknown): value is Record<string, unknown> => !!value && typeof value === 'object' && !Array.isArray(value)
const snowflake = (value: unknown): value is string => typeof value === 'string' && /^[1-9][0-9]{16,19}$/.test(value)

export function reactionRoleDispatch(packet: unknown, botId: string | undefined) {
  if (!record(packet) || (packet.t !== 'MESSAGE_REACTION_ADD' && packet.t !== 'MESSAGE_REACTION_REMOVE') || !record(packet.d)) return null
  const { guild_id, channel_id, message_id, user_id, emoji, member, burst, type } = packet.d
  if (!snowflake(guild_id) || !snowflake(channel_id) || !snowflake(message_id) || !snowflake(user_id) || user_id === botId
    || burst === true || (type !== undefined && type !== 0) || !record(emoji)
    || !(snowflake(emoji.id) || (emoji.id === null && typeof emoji.name === 'string' && emoji.name.length <= 32))) return null
  if (record(member) && record(member.user) && member.user.bot === true) return null
  return {
    guildId: guild_id,
    changes: {
      channelId: channel_id, messageId: message_id, userId: user_id,
      action: packet.t === 'MESSAGE_REACTION_ADD' ? 'add' : 'remove',
      emoji: { id: emoji.id, name: typeof emoji.name === 'string' ? emoji.name.slice(0, 32) : null },
    },
  }
}

export function registerReactionRoles(client: Client, origin: string, token: string) {
  const endpoint = new URL('/api/webhooks/reaction-role-events', origin)
  const windows = new RateWindows(90)
  const pending = new Map<string, Promise<void>>()
  let queued = 0

  client.on(Events.Raw, (packet: unknown) => {
    const event = reactionRoleDispatch(packet, client.user?.id)
    if (!event || queued >= 48 || !windows.allow(event.guildId)) return

    // Gateway events for a member must reach the webhook in order, including retries.
    const key = event.guildId + ':' + event.changes.userId
    queued++
    const work = (pending.get(key) ?? Promise.resolve()).then(async () => {
      const relay = () => fetch(endpoint, {
        method: 'POST', redirect: 'error', signal: AbortSignal.timeout(15_000),
        headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' },
        body: JSON.stringify(event),
      }).catch(() => null)
      let result = await relay()
      if (!result || result.status === 502) result = await relay()
      if (!result || !result.ok) log.warn('Prism reaction role event could not be processed.')
    }).finally(() => {
      queued--
      if (pending.get(key) === work) pending.delete(key)
    })
    pending.set(key, work)
  })
}

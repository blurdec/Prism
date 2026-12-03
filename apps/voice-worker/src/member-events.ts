import { randomUUID } from 'node:crypto'
import {
  Client, Events, GatewayIntentBits, Options, Partials,
  type GuildMember, type Message, type NonThreadGuildBasedChannel, type PartialGuildMember, type PartialMessage,
} from 'discord.js'
import { FollowUps, LogGate, RateWindows, clipText, eventKey, readOutcome, roleChanges } from './member-relay.js'

const token = process.env.DISCORD_BOT_TOKEN?.trim()
const relaySecret = process.env.PRISM_MEMBER_EVENTS_TOKEN?.trim()
const origin = process.env.PRISM_MEMBER_EVENTS_ORIGIN?.trim()
// Message text in server logs needs Discord's privileged Message Content intent. Leave it off to log
// edits and deletions without their text.
const messageContent = process.env.PRISM_MEMBER_MESSAGE_CONTENT?.trim() === 'true'
if (!token || !relaySecret || relaySecret.length < 32 || !origin) throw new Error('Configure the Discord bot and member events relay.')
const endpoint = new URL('/api/webhooks/member-events', origin)
if (endpoint.protocol !== 'https:') throw new Error('Member events relay requires HTTPS.')

const intents = [GatewayIntentBits.Guilds, GatewayIntentBits.GuildMembers, GatewayIntentBits.GuildMessages]
if (messageContent) intents.push(GatewayIntentBits.MessageContent)
const client = new Client({
  intents, partials: [Partials.GuildMember, Partials.Message, Partials.Channel],
  makeCache: Options.cacheWithLimits({ ...Options.DefaultMakeCacheSettings, MessageManager: 100 }),
})

const memberWindows = new RateWindows(12)
const logWindows = new RateWindows(60)
const gate = new LogGate()
const followUps = new FollowUps()
let inFlight = 0

async function send(guildId: string, server: string, changes: Record<string, unknown>, windows: RateWindows) {
  if (inFlight >= 24 || !windows.allow(guildId)) return
  const body = JSON.stringify({ guildId, changes: { ...changes, server: server.slice(0, 100) } })
  inFlight++
  try {
    const post = () => fetch(endpoint, {
      method: 'POST', redirect: 'error', signal: AbortSignal.timeout(20_000),
      headers: { Authorization: 'Bearer ' + relaySecret, 'Content-Type': 'application/json' }, body,
    })
    let response = await post().catch(() => null)
    if (!response || response.status === 502) response = await post().catch(() => null)
    if (!response) return console.warn('Prism could not connect to the member relay.')
    if ([401, 503].includes(response.status)) return console.warn('Prism member relay is unavailable or misconfigured.')
    const outcome = readOutcome(await response.json().catch(() => null))
    if (!response.ok) console.warn('Prism could not confirm a member message delivery.')
    if (!outcome) return
    gate.remember(guildId, outcome.logEvents)
    const followUp = outcome.followUp
    if (followUp) {
      followUps.schedule(guildId + ':' + followUp.userId, followUp.delaySeconds * 1_000, () => {
        void send(guildId, server, { kind: 'autorole', id: eventKey('autorole', followUp.userId, Date.now()), userId: followUp.userId }, memberWindows)
      })
    }
  } catch {
    console.warn('Prism could not connect to the member relay.')
  } finally {
    inFlight--
  }
}

function memberEvent(member: GuildMember | PartialGuildMember, kind: 'join' | 'leave') {
  const { user, guild } = member
  const id = kind === 'join' && member.joinedTimestamp ? user.id + ':' + member.joinedTimestamp : randomUUID()
  void send(guild.id, guild.name, {
    kind, id, userId: user.id, username: user.globalName ?? user.username,
    count: guild.memberCount, bot: user.bot, avatar: user.displayAvatarURL({ extension: 'webp' }),
  }, memberWindows)
}

function logEvent(guildId: string, server: string, changes: Record<string, unknown>) {
  if (gate.shouldForward(guildId)) void send(guildId, server, changes, logWindows)
}

function authorRoles(message: Message | PartialMessage) {
  return message.member ? [...message.member.roles.cache.keys()].filter(id => id !== message.guildId) : []
}

client.on(Events.GuildMemberAdd, member => memberEvent(member, 'join'))
client.on(Events.GuildMemberRemove, member => memberEvent(member, 'leave'))

client.on(Events.GuildMemberUpdate, (before, after) => {
  if (before.partial) return
  const change = roleChanges([...before.roles.cache.keys()], [...after.roles.cache.keys()], after.guild.id)
  if (!change.added.length && !change.removed.length) return
  logEvent(after.guild.id, after.guild.name, {
    kind: 'member-roles', id: eventKey('roles', after.id, Date.now()), userId: after.id,
    added: change.added.slice(0, 50), removed: change.removed.slice(0, 50), roles: change.roles.slice(0, 250),
  })
})

client.on(Events.MessageDelete, message => {
  if (!message.guild || message.author?.bot || message.webhookId) return
  logEvent(message.guild.id, message.guild.name, {
    kind: 'message-delete', id: eventKey('delete', message.id), channelId: message.channelId, messageId: message.id,
    authorId: message.author?.id ?? null, authorRoles: authorRoles(message), bot: false,
    content: messageContent && !message.partial ? clipText(message.content) : null,
  })
})

client.on(Events.MessageUpdate, (before, after) => {
  if (!after.guild || after.partial || after.author.bot || after.webhookId) return
  if (!before.partial && before.content === after.content) return
  logEvent(after.guild.id, after.guild.name, {
    kind: 'message-edit', id: eventKey('edit', after.id, after.editedTimestamp ?? Date.now()), channelId: after.channelId,
    messageId: after.id, authorId: after.author.id, authorRoles: authorRoles(after), bot: false,
    before: messageContent && !before.partial ? clipText(before.content) : null, after: messageContent ? clipText(after.content) : null,
  })
})

function channelEvent(channel: NonThreadGuildBasedChannel, action: 'create' | 'update' | 'delete') {
  logEvent(channel.guild.id, channel.guild.name, {
    kind: 'channel', id: eventKey('channel', action, channel.id, Date.now()), action, channelId: channel.id,
    name: channel.name.slice(0, 100) || 'unnamed', type: channel.type, parentId: channel.parentId ?? null,
  })
}

client.on(Events.ChannelCreate, channel => channelEvent(channel, 'create'))
client.on(Events.ChannelDelete, channel => { if (!channel.isDMBased()) channelEvent(channel, 'delete') })
client.on(Events.ChannelUpdate, (before, after) => {
  if (before.isDMBased() || after.isDMBased()) return
  if (before.name !== after.name || before.parentId !== after.parentId) channelEvent(after, 'update')
})

client.once(Events.ClientReady, () => console.info('Prism member worker connected.'))
client.on(Events.Error, () => console.warn('Prism member gateway reported an error.'))
for (const signal of ['SIGTERM', 'SIGINT'] as const) process.once(signal, () => { followUps.clear(); void client.destroy() })
await client.login(token).catch(() => { console.error('Prism could not sign in to the member gateway.'); process.exitCode = 1 })

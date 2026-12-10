import { registerReactionRoles } from './reaction-roles.js'
import { readMemberConfig } from './config.js'
import { log } from './log.js'
import { randomUUID } from 'node:crypto'
import { startVoiceXp } from './voice-xp.js'
import {
  Client, Events, GatewayIntentBits, Options, Partials,
  type GuildMember, type Message, type MessageReaction, type NonThreadGuildBasedChannel, type PartialGuildMember, type PartialMessage,
  type PartialMessageReaction,
} from 'discord.js'
import {
  FeatureGate, FollowUps, LogGate, MessageGate, RateWindows, clipText, eventKey, matchTrigger, readOutcome, roleChanges, voiceForward, watchedAuditActions,
} from './member-relay.js'

const { token, relaySecret, origin, messageContent } = readMemberConfig(process.env)
// Message text in server logs needs Discord's privileged Message Content intent. Leave it off to log
// edits and deletions without their text.
const endpoint = new URL('/api/webhooks/member-events', origin)

// Voice states (Chambers), reactions (Starboard) and moderation (audit log entries for Anti-nuke) are not privileged.
const intents = [GatewayIntentBits.Guilds, GatewayIntentBits.GuildMembers, GatewayIntentBits.GuildMessages,
  GatewayIntentBits.GuildVoiceStates, GatewayIntentBits.GuildMessageReactions, GatewayIntentBits.GuildModeration]
if (messageContent) intents.push(GatewayIntentBits.MessageContent)
const client = new Client({
  intents, partials: [Partials.GuildMember, Partials.Message, Partials.Channel, Partials.Reaction, Partials.User],
  makeCache: Options.cacheWithLimits({ ...Options.DefaultMakeCacheSettings, MessageManager: 100 }),
})

registerReactionRoles(client, origin, relaySecret)

const stopVoiceXp = startVoiceXp(client, origin, relaySecret)

const memberWindows = new RateWindows(12)
const logWindows = new RateWindows(60)
const gate = new LogGate()
const messageGate = new MessageGate()
const messageWindows = new RateWindows(120)
const followUps = new FollowUps()
const features = new FeatureGate()
const featureWindows = new RateWindows(120)
const starDebounce = new FollowUps(5_000, 60_000)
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
    if (!response) return log.warn('Prism could not connect to the member relay.')
    if ([401, 503].includes(response.status)) return log.warn('Prism member relay is unavailable or misconfigured.')
    const outcome = readOutcome(await response.json().catch(() => null))
    if (!response.ok) log.warn('Prism could not confirm a member message delivery.')
    if (!outcome) return
    gate.remember(guildId, outcome.logEvents)
    if (outcome.messages) messageGate.remember(guildId, outcome.messages)
    if (outcome.features) features.remember(guildId, outcome.features)
    const followUp = outcome.followUp
    if (followUp) {
      followUps.schedule(guildId + ':' + followUp.userId, followUp.delaySeconds * 1_000, () => {
        void send(guildId, server, { kind: 'autorole', id: eventKey('autorole', followUp.userId, Date.now()), userId: followUp.userId }, memberWindows)
      })
    }
  } catch {
    log.warn('Prism could not connect to the member relay.')
  } finally {
    inFlight--
  }
}

function memberEvent(member: GuildMember | PartialGuildMember, kind: 'join' | 'leave' | 'boost') {
  const { user, guild } = member
  const id = kind === 'join' && member.joinedTimestamp ? user.id + ':' + member.joinedTimestamp
    : kind === 'boost' && member.premiumSinceTimestamp ? 'boost:' + user.id + ':' + member.premiumSinceTimestamp : randomUUID()
  void send(guild.id, guild.name, {
    kind, id, userId: user.id, username: user.globalName ?? user.username,
    // A boost reports the server's boost count instead of its member count.
    count: kind === 'boost' ? guild.premiumSubscriptionCount ?? 0 : guild.memberCount, bot: user.bot, avatar: user.displayAvatarURL({ extension: 'webp' }),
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
  // Membership Screening passed: the website gives auto roles now (it skips members who are still pending).
  // A member started boosting: the website posts the boost thank-you, if one is set.
  if (!before.premiumSinceTimestamp && after.premiumSinceTimestamp) memberEvent(after, 'boost')
  if (before.pending && !after.pending && !after.user.bot) {
    void send(after.guild.id, after.guild.name, { kind: 'autorole', id: eventKey('screening', after.id, Date.now()), userId: after.id }, memberWindows)
  }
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

// Forward messages only when the guild's configured rules need them.
// Matching triggers needs the Message Content intent; without it Discord sends empty text.
client.on(Events.MessageCreate, message => {
  if (!message.guild || message.author.bot || message.webhookId || message.system) return
  const guildId = message.guild.id
  const parentId = message.channel.isThread() ? message.channel.parentId : null
  const rules = messageGate.rules(guildId)
  let xp = true
  let autoReact = !parentId
  let triggerId: string | null = null
  if (!rules) {
    // Probe once; hold further messages for up to 30 seconds until the relay answers.
    messageGate.remember(guildId, { xpCooldownSeconds: null, triggers: [] }, Date.now(), 30_000)
  } else {
    xp = rules.xpCooldownSeconds !== null && messageGate.ready('xp:' + guildId + ':' + message.author.id, rules.xpCooldownSeconds)
    const rule = messageContent ? matchTrigger(rules.triggers, message.content, message.channelId, parentId, authorRoles(message)) : undefined
    if (rule && (rule.cooldownSeconds === 0 || messageGate.ready('rays:' + guildId + ':' + rule.id + ':' + message.channelId, rule.cooldownSeconds))) triggerId = rule.id
    const sticky = rules.sticky?.find(item => item.channelId === message.channelId)
    autoReact = !parentId && rules.autoReactChannelIds?.includes(message.channelId) === true
      && messageGate.ready('auto-react:' + guildId + ':' + message.channelId, 5)
    if (!xp && !triggerId && !autoReact && rules.honeypotChannelId !== message.channelId
      && (!sticky || !messageGate.ready('sticky:' + guildId + ':' + message.channelId, sticky.cooldownSeconds))) return
  }
  void send(guildId, message.guild.name, {
    kind: 'message', id: message.id, channelId: message.channelId, parentId, userId: message.author.id,
    roles: authorRoles(message).slice(0, 250), xp, triggerId, autoReact,
  }, messageWindows)
})

// ---------- Wave 3: Chambers, Starboard and Anti-nuke ----------

// Until a guild's rules are known, forward one event as a probe and hold the rest for 30 seconds.
function probe(guildId: string) {
  const rules = features.rules(guildId)
  if (rules === undefined) features.remember(guildId, null, Date.now(), 30_000)
  return rules
}

client.on(Events.VoiceStateUpdate, (before, after) => {
  if (before.channelId === after.channelId || !after.member || after.member.user.bot) return
  const guild = after.guild
  // Server logs → voice: joined, left or moved (sent only while logging is on for this server).
  logEvent(guild.id, guild.name, { kind: 'voice-log', id: eventKey('vlog', after.id, Date.now()), userId: after.id, joinedId: after.channelId, leftId: before.channelId })
  const leftEmpty = !!before.channel && before.channel.members.size === 0
  const rules = probe(guild.id)
  if (!voiceForward(rules, after.channelId, before.channelId, leftEmpty)) return
  void send(guild.id, guild.name, {
    kind: 'voice', id: eventKey('voice', after.id, Date.now()), userId: after.id,
    name: (after.member.displayName || after.member.user.username).slice(0, 100),
    joinedId: after.channelId, leftId: before.channelId, leftEmpty,
  }, featureWindows)
})

function reactionEvent(reaction: MessageReaction | PartialMessageReaction) {
  const message = reaction.message
  if (!message.guildId || !message.guild) return
  const rules = probe(message.guildId)
  if (rules === null || (rules && rules.starEmoji !== reaction.emoji.name)) return
  const guild = message.guild
  const parentId = message.channel.isThread() ? message.channel.parentId : null
  // Wait for reactions to settle, then forward once; the relay counts them from Discord.
  starDebounce.schedule('star:' + message.id, 3_000, () => {
    void send(guild.id, guild.name, { kind: 'reaction', id: eventKey('star', message.id, Date.now()), channelId: message.channelId, messageId: message.id, parentId }, featureWindows)
  })
}

// Bot reactions never count toward Starboard, so Auto Reacts should not enqueue a tally.
client.on(Events.MessageReactionAdd, (reaction, user) => { if (!user.bot && user.id !== client.user?.id) reactionEvent(reaction) })
client.on(Events.MessageReactionRemove, (reaction, user) => { if (!user.bot && user.id !== client.user?.id) reactionEvent(reaction) })

client.on(Events.GuildAuditLogEntryCreate, (entry, guild) => {
  if (!watchedAuditActions.has(entry.action) || !entry.executorId) return
  const rules = probe(guild.id)
  if (rules === null || (rules && !rules.antiNuke)) return
  void send(guild.id, guild.name, {
    kind: 'audit', id: entry.id, actionType: entry.action, actorId: entry.executorId, targetId: typeof entry.targetId === 'string' ? entry.targetId : null,
  }, featureWindows)
})

// Ends giveaways whose time is up, sends scheduled messages and reminders, and runs auto delete, about once a minute.
const tickEndpoint = new URL('/api/webhooks/community-tick', origin)
const tick = setInterval(() => {
  void fetch(tickEndpoint, { method: 'POST', redirect: 'error', signal: AbortSignal.timeout(25_000), headers: { Authorization: 'Bearer ' + relaySecret, 'X-Prism-Member-Gateway': client.isReady() ? 'connected' : 'disconnected' } })
    .then(response => { if (!response.ok && response.status !== 503) log.warn('Prism giveaway check failed.') })
    .catch(() => log.warn('Prism could not reach the giveaway check.'))
}, 60_000)
tick.unref()

client.once(Events.ClientReady, () => log.info('Prism member worker connected.'))
client.on(Events.Error, () => log.warn('Prism member gateway reported an error.'))
for (const signal of ['SIGTERM', 'SIGINT'] as const) process.once(signal, () => { followUps.clear(); starDebounce.clear(); stopVoiceXp(); clearInterval(tick); void client.destroy() })
await client.login(token).catch(() => { log.error('Prism could not sign in to the member gateway.'); process.exitCode = 1 })

// Local fake of the Discord REST API for running the dashboard without a real bot or guild.
// Start: node scripts/local/fake-discord.mjs   (listens on FAKE_DISCORD_PORT, default 5999)
// The app reaches it through scripts/local/redirect-discord.mjs (see scripts/local/README.md).
// State lives in memory and resets on restart. Every request is logged as one JSON line to FAKE_DISCORD_LOG.
import { createServer } from 'node:http'
import { appendFileSync } from 'node:fs'

const port = Number(process.env.FAKE_DISCORD_PORT || 5999)
const logFile = process.env.FAKE_DISCORD_LOG || ''

export const ids = {
  guild: '1500000000000000001',
  viewer: '1500000000000000002',
  app: '1500000000000000003',
  otherGuild: '1500000000000000004',
  alice: '1500000000000000011',
  bob: '1500000000000000012',
  carol: '1500000000000000013',
}

let counter = 0n
const snowflake = () => String(((BigInt(Date.now()) - 1420070400000n) << 22n) + (counter++ % 4096n))

const P = Object.fromEntries(Object.entries({
  CREATE_INSTANT_INVITE: 0, KICK_MEMBERS: 1, BAN_MEMBERS: 2, ADMINISTRATOR: 3, MANAGE_CHANNELS: 4, MANAGE_GUILD: 5,
  ADD_REACTIONS: 6, VIEW_AUDIT_LOG: 7, VIEW_CHANNEL: 10, SEND_MESSAGES: 11, MANAGE_MESSAGES: 13, EMBED_LINKS: 14,
  ATTACH_FILES: 15, READ_MESSAGE_HISTORY: 16, MENTION_EVERYONE: 17, USE_EXTERNAL_EMOJIS: 18, CONNECT: 20, SPEAK: 21,
  MOVE_MEMBERS: 24, MANAGE_NICKNAMES: 27, MANAGE_ROLES: 28, MANAGE_WEBHOOKS: 29, MANAGE_GUILD_EXPRESSIONS: 30,
  MANAGE_EVENTS: 33, MANAGE_THREADS: 34, CREATE_PUBLIC_THREADS: 35, SEND_MESSAGES_IN_THREADS: 38, MODERATE_MEMBERS: 40,
  CREATE_EVENTS: 44, SEND_POLLS: 49,
}).map(([name, bit]) => [name, 1n << BigInt(bit)]))
const all = Object.values(P).reduce((a, b) => a | b, 0n)
const everyonePerms = P.VIEW_CHANNEL | P.SEND_MESSAGES | P.READ_MESSAGE_HISTORY | P.ADD_REACTIONS | P.CONNECT | P.SPEAK
  | P.EMBED_LINKS | P.ATTACH_FILES | P.USE_EXTERNAL_EMOJIS | P.CREATE_INSTANT_INVITE | P.SEND_MESSAGES_IN_THREADS
const botPerms = process.env.FAKE_DISCORD_BOT_ADMIN === '0' ? all & ~P.ADMINISTRATOR : all

const user = (id, username, extra = {}) => ({ id, username, global_name: username, discriminator: '0', avatar: null, bot: false, ...extra })
const users = new Map([
  [ids.viewer, user(ids.viewer, 'owner')],
  [ids.app, user(ids.app, 'Prism', { bot: true })],
  [ids.alice, user(ids.alice, 'alice')],
  [ids.bob, user(ids.bob, 'bob')],
  [ids.carol, user(ids.carol, 'carol')],
])

const role = (id, name, position, permissions, extra = {}) => ({ id, name, position, permissions: String(permissions), color: 0,
  hoist: false, managed: false, mentionable: false, icon: null, unicode_emoji: null, flags: 0, ...extra })
const roles = new Map([
  [ids.guild, role(ids.guild, '@everyone', 0, everyonePerms)],
  ['1500000000000000101', role('1500000000000000101', 'Prism', 10, botPerms, { managed: true, tags: { bot_id: ids.app }, color: 0x8b5cf6 })],
  ['1500000000000000102', role('1500000000000000102', 'Admin', 9, P.ADMINISTRATOR, { color: 0xef4444, hoist: true })],
  ['1500000000000000103', role('1500000000000000103', 'Moderator', 8, P.KICK_MEMBERS | P.BAN_MEMBERS | P.MODERATE_MEMBERS | P.MANAGE_MESSAGES, { color: 0x3b82f6, hoist: true })],
  ['1500000000000000104', role('1500000000000000104', 'VIP', 5, 0n, { color: 0xf59e0b })],
  ['1500000000000000105', role('1500000000000000105', 'Verified', 4, 0n, { color: 0x22c55e })],
  ['1500000000000000106', role('1500000000000000106', 'Member', 3, 0n)],
  ['1500000000000000107', role('1500000000000000107', 'Muted', 2, 0n)],
  ['1500000000000000108', role('1500000000000000108', 'Owner role', 12, P.ADMINISTRATOR, { color: 0xffffff })],
])

const channel = (id, name, type, position, parent_id = null, extra = {}) => ({ id, guild_id: ids.guild, name, type, position,
  parent_id, permission_overwrites: [], nsfw: false, topic: null, rate_limit_per_user: 0, ...extra })
const channels = new Map()
const addChannel = c => channels.set(c.id, c)
;[
  channel('1500000000000000201', 'Information', 4, 0),
  channel('1500000000000000202', 'welcome', 0, 1, '1500000000000000201'),
  channel('1500000000000000203', 'rules', 0, 2, '1500000000000000201'),
  channel('1500000000000000204', 'announcements', 5, 3, '1500000000000000201'),
  channel('1500000000000000210', 'Community', 4, 4),
  channel('1500000000000000211', 'general', 0, 5, '1500000000000000210'),
  channel('1500000000000000212', 'bot-commands', 0, 6, '1500000000000000210'),
  channel('1500000000000000213', 'suggestions', 0, 7, '1500000000000000210'),
  channel('1500000000000000214', 'starboard', 0, 8, '1500000000000000210'),
  channel('1500000000000000215', 'giveaways', 0, 9, '1500000000000000210'),
  channel('1500000000000000216', 'live', 0, 10, '1500000000000000210'),
  channel('1500000000000000217', 'help', 15, 11, '1500000000000000210'),
  channel('1500000000000000220', 'Voice', 4, 12),
  channel('1500000000000000221', 'Lounge', 2, 13, '1500000000000000220', { bitrate: 64000, user_limit: 0 }),
  channel('1500000000000000222', 'Music', 2, 14, '1500000000000000220', { bitrate: 64000, user_limit: 0 }),
  channel('1500000000000000223', 'Create a room', 2, 15, '1500000000000000220', { bitrate: 64000, user_limit: 0 }),
  channel('1500000000000000230', 'Staff', 4, 16, null, { permission_overwrites: [{ id: ids.guild, type: 0, allow: '0', deny: String(P.VIEW_CHANNEL) }] }),
  channel('1500000000000000231', 'mod-log', 0, 17, '1500000000000000230', { permission_overwrites: [{ id: ids.guild, type: 0, allow: '0', deny: String(P.VIEW_CHANNEL) }] }),
  channel('1500000000000000232', 'server-log', 0, 18, '1500000000000000230', { permission_overwrites: [{ id: ids.guild, type: 0, allow: '0', deny: String(P.VIEW_CHANNEL) }] }),
  channel('1500000000000000233', 'tickets', 4, 19, null),
].forEach(addChannel)

const member = (id, roleIds, extra = {}) => ({ user: users.get(id), roles: roleIds, nick: null, avatar: null, joined_at: '2026-11-01T10:00:00.000Z',
  premium_since: null, deaf: false, mute: false, pending: false, flags: 0, communication_disabled_until: null, ...extra })
const members = new Map([
  [ids.viewer, member(ids.viewer, ['1500000000000000108'])],
  [ids.app, member(ids.app, ['1500000000000000101'])],
  [ids.alice, member(ids.alice, ['1500000000000000103', '1500000000000000106'])],
  [ids.bob, member(ids.bob, ['1500000000000000106'])],
  [ids.carol, member(ids.carol, ['1500000000000000105'])],
])

const guild = {
  id: ids.guild, name: 'Prism Test Server', icon: null, banner: null, splash: null, owner_id: ids.viewer,
  features: ['COMMUNITY', 'NEWS'], verification_level: 1, explicit_content_filter: 2, mfa_level: 0, premium_tier: 1,
  system_channel_id: '1500000000000000211', rules_channel_id: '1500000000000000203', public_updates_channel_id: '1500000000000000231',
  preferred_locale: 'en-US', description: null, nsfw_level: 0,
}
const otherGuild = { id: ids.otherGuild, name: 'Server without Prism', icon: null }

const messages = new Map() // channelId -> Map(id -> message)
const commands = new Map() // id -> command
const automod = new Map()
const events = new Map()
const invites = new Map([['prismtest', { code: 'prismtest', guild: { id: ids.guild }, channel: { id: '1500000000000000211', name: 'general', type: 0 },
  inviter: users.get(ids.viewer), uses: 7, max_uses: 0, max_age: 0, temporary: false, created_at: '2026-11-01T10:00:00.000Z' }]])
const bans = new Map()
const emojis = new Map([['1500000000000000301', { id: '1500000000000000301', name: 'prism', animated: false, available: true, roles: [] }]])
const dmChannels = new Map()

const send = (res, status, body, headers = {}) => {
  res.writeHead(status, { 'Content-Type': 'application/json', ...headers })
  res.end(body === undefined ? '' : JSON.stringify(body))
}
const unknown = (code, message) => ({ code, message })

function channelMessages(channelId) {
  if (!messages.has(channelId)) messages.set(channelId, new Map())
  return messages.get(channelId)
}

function makeMessage(channelId, body, author = users.get(ids.app)) {
  return { id: snowflake(), channel_id: channelId, guild_id: channels.has(channelId) ? ids.guild : undefined, author,
    content: body.content ?? '', embeds: body.embeds ?? [], components: body.components ?? [], attachments: [],
    flags: body.flags ?? 0, poll: body.poll ?? null, timestamp: new Date().toISOString(), edited_timestamp: null,
    pinned: false, mentions: [], mention_roles: [], reactions: [], type: 0, message_reference: body.message_reference }
}

function memberPermissions(userId) {
  const m = members.get(userId)
  if (!m) return 0n
  if (userId === guild.owner_id) return all
  let perms = BigInt(roles.get(ids.guild).permissions)
  for (const id of m.roles) perms |= BigInt(roles.get(id)?.permissions ?? 0)
  return perms & P.ADMINISTRATOR ? all : perms
}

async function route(method, path, query, body, auth) {
  const bot = auth.startsWith('Bot ')
  const bearer = auth.startsWith('Bearer ')
  const m = (pattern) => path.match(pattern)
  let x

  if (path === '/oauth2/token' && method === 'POST') return [200, { access_token: 'fake-user-token', expires_in: 604800, scope: 'identify guilds', token_type: 'Bearer' }]
  if (path === '/users/@me' && method === 'GET') return [200, bot ? users.get(ids.app) : users.get(ids.viewer)]
  if (path === '/users/@me' && method === 'PATCH') { Object.assign(users.get(ids.app), body); return [200, users.get(ids.app)] }
  if (path === '/users/@me/guilds' && method === 'GET') {
    if (bot) return [200, [{ id: guild.id, name: guild.name, icon: null, owner: false, permissions: String(botPerms) }]]
    if (!bearer) return [401, unknown(0, '401: Unauthorized')]
    return [200, [
      { id: guild.id, name: guild.name, icon: null, owner: true, permissions: String(all), features: guild.features },
      { id: otherGuild.id, name: otherGuild.name, icon: null, owner: false, permissions: String(P.MANAGE_GUILD), features: [] },
    ]]
  }
  if (path === '/users/@me/channels' && method === 'POST') {
    const id = dmChannels.get(body.recipient_id) ?? snowflake()
    dmChannels.set(body.recipient_id, id)
    return [200, { id, type: 1, recipients: [users.get(body.recipient_id) ?? user(body.recipient_id, 'member')] }]
  }
  if ((x = m(/^\/users\/(\d+)$/)) && method === 'GET') return users.has(x[1]) ? [200, users.get(x[1])] : [404, unknown(10013, 'Unknown User')]
  if (path === '/applications/@me' && method === 'GET') return [200, { id: ids.app, name: 'Prism', description: 'Prism test bot', icon: null,
    bot_public: true, flags: (1 << 13) | (1 << 15) | (1 << 19), approximate_guild_count: 1, bot: users.get(ids.app), interactions_endpoint_url: null }]
  if (path === '/applications/@me' && method === 'PATCH') return [200, { id: ids.app, ...body }]

  if ((x = m(/^\/applications\/\d+\/(?:guilds\/\d+\/)?commands$/))) {
    if (method === 'GET') return [200, [...commands.values()]]
    if (method === 'PUT') { commands.clear(); for (const c of body) { const id = snowflake(); commands.set(id, { ...c, id }) } return [200, [...commands.values()]] }
    if (method === 'POST') {
      const existing = [...commands.values()].find(c => c.name === body.name)
      const id = existing?.id ?? snowflake()
      commands.set(id, { ...body, id, application_id: ids.app, guild_id: ids.guild, version: snowflake() })
      return [existing ? 200 : 201, commands.get(id)]
    }
  }
  if ((x = m(/^\/applications\/\d+\/(?:guilds\/\d+\/)?commands\/(\d+)$/))) {
    if (!commands.has(x[1])) return [404, unknown(10063, 'Unknown application command')]
    if (method === 'PATCH') { Object.assign(commands.get(x[1]), body); return [200, commands.get(x[1])] }
    if (method === 'DELETE') { commands.delete(x[1]); return [204] }
    return [200, commands.get(x[1])]
  }

  if ((x = m(/^\/guilds\/(\d+)$/))) {
    if (x[1] === ids.otherGuild) return [bot ? 404 : 403, unknown(10004, 'Unknown Guild')]
    if (x[1] !== ids.guild) return [404, unknown(10004, 'Unknown Guild')]
    if (method === 'PATCH') { Object.assign(guild, body); return [200, guild] }
    return [200, { ...guild, roles: [...roles.values()], emojis: [...emojis.values()],
      ...(query.get('with_counts') === 'true' ? { approximate_member_count: 42, approximate_presence_count: 12 } : {}) }]
  }
  const g = m(/^\/guilds\/(\d+)(\/.*)$/)
  if (g) {
    if (g[1] !== ids.guild) return [404, unknown(10004, 'Unknown Guild')]
    const sub = g[2]
    if (sub === '/roles' && method === 'GET') return [200, [...roles.values()]]
    if (sub === '/roles' && method === 'POST') {
      const id = snowflake()
      const position = Math.max(...[...roles.values()].filter(r => r.id !== ids.guild).map(r => r.position)) > 0 ? 1 : 1
      for (const r of roles.values()) if (r.id !== ids.guild && r.position >= position) r.position++
      roles.set(id, role(id, body.name ?? 'new role', position, BigInt(body.permissions ?? 0), { color: body.color ?? 0, hoist: !!body.hoist, mentionable: !!body.mentionable }))
      return [200, roles.get(id)]
    }
    if (sub === '/roles' && method === 'PATCH') { for (const { id, position } of body) if (roles.has(id)) roles.get(id).position = position; return [200, [...roles.values()]] }
    if ((x = sub.match(/^\/roles\/(\d+)$/))) {
      if (!roles.has(x[1])) return [404, unknown(10011, 'Unknown Role')]
      if (method === 'PATCH') { Object.assign(roles.get(x[1]), body, body.permissions !== undefined ? { permissions: String(body.permissions) } : {}); return [200, roles.get(x[1])] }
      if (method === 'DELETE') { roles.delete(x[1]); return [204] }
      return [200, roles.get(x[1])]
    }
    if (sub === '/channels' && method === 'GET') return [200, [...channels.values()]]
    if (sub === '/channels' && method === 'POST') {
      const c = channel(snowflake(), body.name, body.type ?? 0, body.position ?? channels.size, body.parent_id ?? null,
        { permission_overwrites: body.permission_overwrites ?? [], topic: body.topic ?? null, rate_limit_per_user: body.rate_limit_per_user ?? 0,
          ...(body.type === 2 ? { bitrate: body.bitrate ?? 64000, user_limit: body.user_limit ?? 0 } : {}) })
      addChannel(c)
      return [201, c]
    }
    if (sub === '/channels' && method === 'PATCH') { for (const { id, position, parent_id } of body) if (channels.has(id)) Object.assign(channels.get(id), position !== undefined ? { position } : {}, parent_id !== undefined ? { parent_id } : {}); return [204] }
    if (sub.startsWith('/members') && method === 'GET' && (sub === '/members' || sub === '/members/search')) {
      const q = (query.get('query') ?? '').toLowerCase()
      const limit = Number(query.get('limit') ?? 1)
      return [200, [...members.values()].filter(mm => !q || [mm.user.username, mm.user.global_name, mm.nick].some(name => name?.toLowerCase().startsWith(q))).slice(0, limit)]
    }
    if (sub === '/members/@me' && method === 'PATCH') {
      const bot = members.get(ids.app)
      const { display_name_font_id, display_name_effect_id, display_name_colors, ...profile } = body
      Object.assign(bot, profile)
      if (display_name_colors !== undefined) bot.display_name_styles = display_name_colors === null ? null
        : { font_id: display_name_font_id, effect_id: display_name_effect_id, colors: display_name_colors }
      return [200, bot]
    }
    if ((x = sub.match(/^\/members\/(\d+)$/))) {
      if (!members.has(x[1])) return [404, unknown(10007, 'Unknown Member')]
      if (method === 'PATCH') { Object.assign(members.get(x[1]), body); return [200, members.get(x[1])] }
      if (method === 'DELETE') { members.delete(x[1]); return [204] }
      return [200, members.get(x[1])]
    }
    if ((x = sub.match(/^\/members\/(\d+)\/roles\/(\d+)$/))) {
      const mm = members.get(x[1])
      if (!mm) return [404, unknown(10007, 'Unknown Member')]
      if (!roles.has(x[2])) return [404, unknown(10011, 'Unknown Role')]
      if (method === 'PUT' && !mm.roles.includes(x[2])) mm.roles.push(x[2])
      if (method === 'DELETE') mm.roles = mm.roles.filter(id => id !== x[2])
      return [204]
    }
    if (sub === '/bans' && method === 'GET') return [200, [...bans.values()]]
    if ((x = sub.match(/^\/bans\/(\d+)$/))) {
      if (method === 'PUT') { bans.set(x[1], { user: users.get(x[1]) ?? user(x[1], 'banned'), reason: body?.reason ?? null }); members.delete(x[1]); return [204] }
      if (method === 'DELETE') { bans.delete(x[1]); return [204] }
      return bans.has(x[1]) ? [200, bans.get(x[1])] : [404, unknown(10026, 'Unknown Ban')]
    }
    if (sub === '/invites' && method === 'GET') return [200, [...invites.values()]]
    if (sub === '/emojis' && method === 'GET') return [200, [...emojis.values()]]
    // Nobody is in a voice channel here: Discord answers 404 with Unknown Voice State.
    if ((x = sub.match(/^\/voice-states\/(\d+|@me)$/)) && method === 'GET') return [404, unknown(10065, 'Unknown Voice State')]
    if ((x = sub.match(/^\/emojis\/(\d+)$/))) return emojis.has(x[1]) ? [200, emojis.get(x[1])] : [404, unknown(10014, 'Unknown Emoji')]
    if (sub === '/auto-moderation/rules') {
      if (method === 'GET') return [200, [...automod.values()]]
      if (method === 'POST') { const id = snowflake(); automod.set(id, { ...body, id, guild_id: ids.guild, creator_id: ids.app }); return [200, automod.get(id)] }
    }
    if ((x = sub.match(/^\/auto-moderation\/rules\/(\d+)$/))) {
      if (!automod.has(x[1])) return [404, unknown(10066, 'Unknown auto moderation rule')]
      if (method === 'PATCH') { Object.assign(automod.get(x[1]), body); return [200, automod.get(x[1])] }
      if (method === 'DELETE') { automod.delete(x[1]); return [204] }
      return [200, automod.get(x[1])]
    }
    if (sub === '/scheduled-events') {
      if (method === 'GET') return [200, [...events.values()]]
      if (method === 'POST') { const id = snowflake(); events.set(id, { ...body, id, guild_id: ids.guild, creator_id: ids.app, status: 1, user_count: 0 }); return [200, events.get(id)] }
    }
    if ((x = sub.match(/^\/scheduled-events\/(\d+)$/))) {
      if (!events.has(x[1])) return [404, unknown(10070, 'Unknown Guild Scheduled Event')]
      if (method === 'PATCH') { Object.assign(events.get(x[1]), body); return [200, events.get(x[1])] }
      if (method === 'DELETE') { events.delete(x[1]); return [204] }
      return [200, events.get(x[1])]
    }
    if (sub === '/audit-logs' && method === 'GET') return [200, { audit_log_entries: [], users: [], webhooks: [] }]
    if (sub === '/webhooks' && method === 'GET') return [200, []]
    if (sub === '/onboarding' && method === 'GET') return [200, { guild_id: ids.guild, prompts: [], default_channel_ids: [], enabled: false, mode: 0 }]
    if (sub === '/member-verification' && method === 'GET') return [200, { version: null, form_fields: [], description: null }]
  }

  if ((x = m(/^\/channels\/(\d+)$/))) {
    const c = channels.get(x[1]) ?? ([...dmChannels.values()].includes(x[1]) ? { id: x[1], type: 1 } : null)
    if (!c) return [404, unknown(10003, 'Unknown Channel')]
    if (method === 'PATCH') { Object.assign(c, body); return [200, c] }
    if (method === 'DELETE') { channels.delete(x[1]); return [200, c] }
    return [200, c]
  }
  if ((x = m(/^\/channels\/(\d+)\/messages$/))) {
    if (!channels.has(x[1]) && ![...dmChannels.values()].includes(x[1])) return [404, unknown(10003, 'Unknown Channel')]
    const store = channelMessages(x[1])
    if (method === 'POST') { const msg = makeMessage(x[1], body); store.set(msg.id, msg); return [200, msg] }
    const limit = Number(query.get('limit') ?? 50)
    const before = query.get('before')
    return [200, [...store.values()].filter(msg => !before || BigInt(msg.id) < BigInt(before)).sort((a, b) => (BigInt(b.id) > BigInt(a.id) ? 1 : -1)).slice(0, limit)]
  }
  if ((x = m(/^\/channels\/(\d+)\/messages\/bulk-delete$/)) && method === 'POST') { for (const id of body.messages ?? []) channelMessages(x[1]).delete(id); return [204] }
  if ((x = m(/^\/channels\/(\d+)\/messages\/(\d+)$/))) {
    const store = channelMessages(x[1])
    if (!store.has(x[2])) return [404, unknown(10008, 'Unknown Message')]
    if (method === 'PATCH') { Object.assign(store.get(x[2]), body, { edited_timestamp: new Date().toISOString() }); return [200, store.get(x[2])] }
    if (method === 'DELETE') { store.delete(x[2]); return [204] }
    return [200, store.get(x[2])]
  }
  if ((x = m(/^\/channels\/(\d+)\/messages\/(\d+)\/reactions\/([^/]+)(?:\/(@me|\d+))?$/))) {
    const msg = channelMessages(x[1]).get(x[2])
    if (!msg) return [404, unknown(10008, 'Unknown Message')]
    if (method === 'PUT') { if (!msg.reactions.some(r => r.emoji.name === decodeURIComponent(x[3]))) msg.reactions.push({ emoji: { name: decodeURIComponent(x[3]), id: null }, count: 1, me: true }); return [204] }
    if (method === 'DELETE') return [204]
    return [200, []]
  }
  if ((x = m(/^\/channels\/(\d+)\/pins(?:\/(\d+))?$/))) return [method === 'GET' ? 200 : 204, method === 'GET' ? [] : undefined]
  if ((x = m(/^\/channels\/(\d+)\/invites$/)) && method === 'POST') {
    const code = Math.random().toString(36).slice(2, 10)
    invites.set(code, { code, guild: { id: ids.guild }, channel: { id: x[1], name: channels.get(x[1])?.name, type: 0 }, inviter: users.get(ids.app),
      uses: 0, max_uses: body?.max_uses ?? 0, max_age: body?.max_age ?? 86400, temporary: false, created_at: new Date().toISOString() })
    return [200, invites.get(code)]
  }
  if ((x = m(/^\/channels\/(\d+)\/webhooks$/))) return [200, method === 'POST' ? { id: snowflake(), token: 'fake-webhook-token', name: body?.name, channel_id: x[1] } : []]
  if ((x = m(/^\/channels\/(\d+)\/permissions\/(\d+)$/))) {
    const c = channels.get(x[1])
    if (!c) return [404, unknown(10003, 'Unknown Channel')]
    c.permission_overwrites = c.permission_overwrites.filter(o => o.id !== x[2])
    if (method === 'PUT') c.permission_overwrites.push({ id: x[2], type: body.type, allow: String(body.allow ?? 0), deny: String(body.deny ?? 0) })
    return [204]
  }
  if ((x = m(/^\/channels\/(\d+)\/threads$/)) && method === 'POST') { const c = channel(snowflake(), body.name, 11, 0, x[1]); addChannel(c); return [201, c] }
  if ((x = m(/^\/webhooks\/(\d+)\/([^/]+)\/messages\/(@original|\d+)$/))) return [200, makeMessage('0', body ?? {})]
  if ((x = m(/^\/webhooks\/(\d+)\/([^/]+)$/)) && method === 'POST') return [200, makeMessage('0', body ?? {})]
  if ((x = m(/^\/invites\/([\w-]+)$/))) return invites.has(x[1]) ? [200, invites.get(x[1])] : [404, unknown(10006, 'Unknown Invite')]
  if ((x = m(/^\/interactions\/(\d+)\/([^/]+)\/callback$/))) return [204]
  return null
}

createServer(async (req, res) => {
  const url = new URL(req.url, 'http://local')
  const path = url.pathname.replace(/^\/api\/v\d+/, '')
  let raw = ''
  for await (const chunk of req) raw += chunk
  let body
  try { body = raw && (req.headers['content-type'] ?? '').includes('json') ? JSON.parse(raw) : raw ? Object.fromEntries(new URLSearchParams(raw)) : undefined } catch { body = raw }
  let status = 500
  try {
    const result = await route(req.method, path, url.searchParams, body, req.headers.authorization ?? '')
    if (!result) { status = 404; send(res, 404, unknown(0, `404: Not Found (fake Discord has no ${req.method} ${path})`)) }
    else { status = result[0]; send(res, result[0], result[1]) }
  } catch (error) {
    send(res, 500, { message: String(error) })
  }
  if (logFile) appendFileSync(logFile, JSON.stringify({ t: new Date().toISOString(), method: req.method, path, query: url.search, status,
    ...(req.method !== 'GET' && body !== undefined ? { body } : {}) }) + '\n')
}).listen(port, '127.0.0.1', () => console.log(`fake Discord on http://127.0.0.1:${port}`))

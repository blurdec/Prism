import { randomUUID } from 'node:crypto'
import { Client, Events, GatewayIntentBits, Partials, type GuildMember, type PartialGuildMember } from 'discord.js'

const token = process.env.DISCORD_BOT_TOKEN?.trim()
const relaySecret = process.env.PRISM_MEMBER_EVENTS_TOKEN?.trim()
const origin = process.env.PRISM_MEMBER_EVENTS_ORIGIN?.trim()
if (!token || !relaySecret || relaySecret.length < 32 || !origin) throw new Error('Configure the Discord bot and member events relay.')
const endpoint = new URL('/api/webhooks/member-events', origin)
if (endpoint.protocol !== 'https:') throw new Error('Member events relay requires HTTPS.')

const client = new Client({ intents: [GatewayIntentBits.Guilds, GatewayIntentBits.GuildMembers], partials: [Partials.GuildMember] })
const windows = new Map<string, { count: number; expires: number }>()
let inFlight = 0

function allow(guildId: string) {
  if (inFlight >= 24) return false
  const now = Date.now()
  const current = windows.get(guildId)
  if (current && current.expires > now) {
    if (current.count >= 12) return false
    current.count++
    return true
  }
  if (windows.size >= 1024) {
    for (const [id, window] of windows) if (window.expires <= now) windows.delete(id)
    if (windows.size >= 1024) return false
  }
  windows.set(guildId, { count: 1, expires: now + 60_000 })
  return true
}

async function send(member: GuildMember | PartialGuildMember, kind: 'join' | 'leave') {
  const { user, guild } = member
  if (!allow(guild.id)) return
  const id = kind === 'join' && member.joinedTimestamp ? user.id + ':' + member.joinedTimestamp : randomUUID()
  const body = JSON.stringify({ guildId: guild.id, changes: {
    kind, id, userId: user.id, username: user.globalName ?? user.username, server: guild.name,
    count: guild.memberCount, bot: user.bot, avatar: user.displayAvatarURL({ extension: 'webp' }),
  } })
  inFlight++
  try {
    const post = () => fetch(endpoint, {
      method: 'POST', redirect: 'error', signal: AbortSignal.timeout(15_000),
      headers: { Authorization: 'Bearer ' + relaySecret, 'Content-Type': 'application/json' }, body,
    })
    const response = await post().catch(() => null)
    if ((!response || response.status === 502) && !(await post()).ok)
      console.warn('Prism could not confirm a member message delivery.')
    else if (response && [401, 503].includes(response.status))
      console.warn('Prism member relay is unavailable or misconfigured.')
  } catch {
    console.warn('Prism could not connect to the member relay.')
  } finally {
    inFlight--
  }
}

client.on(Events.GuildMemberAdd, member => { void send(member, 'join') })
client.on(Events.GuildMemberRemove, member => { void send(member, 'leave') })
client.once(Events.ClientReady, () => console.info('Prism member worker connected.'))
client.on(Events.Error, () => console.warn('Prism member gateway reported an error.'))
for (const signal of ['SIGTERM', 'SIGINT'] as const) process.once(signal, () => { void client.destroy() })
await client.login(token).catch(() => { console.error('Prism could not sign in to the member gateway.'); process.exitCode = 1 })

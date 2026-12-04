import { ChannelType, Events, PermissionFlagsBits, type Client, type Guild, type VoiceBasedChannel } from 'discord.js'

const minuteMs = 60_000
const batchSize = 24

type VoiceMember = { userId: string; roles: string[] }
type Attendance = VoiceMember & { channelId: string; parentId: string | null }
type RoutedAttendance = Attendance & { guildId: string }

// Each record represents uninterrupted eligibility in one channel. Rejoining, muting, moving
// or losing the second participant resets the record. A UTC minute can only be reported once.
export class VoiceMinutes {
  #rooms = new Map<string, Map<string, RoutedAttendance & { since: number }>>()
  #lastMinute = -1

  observe(guildId: string, channelId: string, parentId: string | null, peers: VoiceMember[], now: number) {
    if (peers.length < 2) {
      this.#rooms.delete(channelId)
      return
    }
    const before = this.#rooms.get(channelId)
    this.#rooms.set(channelId, new Map(peers.map(peer => {
      const previous = before?.get(peer.userId)
      const sameRoles = previous && previous.roles.length === peer.roles.length
        && previous.roles.every((role, index) => role === peer.roles[index])
      const since = sameRoles && previous.parentId === parentId ? previous.since : now
      return [peer.userId, { ...peer, guildId, channelId, parentId, since }]
    })))
  }

  clear() { this.#rooms.clear() }

  retainChannels(active: Set<string>) {
    for (const id of this.#rooms.keys()) if (!active.has(id)) this.#rooms.delete(id)
  }

  collect(now: number) {
    const minute = Math.floor(now / minuteMs) - 1
    if (minute <= this.#lastMinute) return null
    this.#lastMinute = minute
    const groups = new Map<string, Attendance[]>()
    for (const room of this.#rooms.values()) {
      for (const { since, guildId, ...member } of room.values()) {
        if (since > minute * minuteMs) continue
        const group = groups.get(guildId)
        if (group) group.push(member)
        else groups.set(guildId, [member])
      }
    }
    return { minute, groups }
  }
}

export function startVoiceXp(client: Client, origin: string, secret: string) {
  const endpoint = new URL('/api/webhooks/voice-xp', origin)
  const attendance = new VoiceMinutes()
  const disabledUntil = new Map<string, number>()
  let lastPulse = Date.now()
  let sending = false

  function refreshRoom(guild: Guild, channel: VoiceBasedChannel, now: number) {
    const me = guild.members.me
    const eligibleRoom = channel.type === ChannelType.GuildVoice && channel.id !== guild.afkChannelId
      && guild.available && me && channel.permissionsFor(me)?.has(PermissionFlagsBits.ViewChannel)
    const peers = eligibleRoom ? [...channel.members.values()]
      .filter(member => !member.user.bot && member.voice.mute === false && member.voice.deaf === false)
      .map(member => ({ userId: member.id, roles: [...member.roles.cache.keys()].filter(id => id !== guild.id).sort() })) : []
    attendance.observe(guild.id, channel.id, channel.parentId, peers, now)
  }

  client.on(Events.VoiceStateUpdate, (before, after) => {
    if (!client.isReady()) return
    if (before.channel) refreshRoom(before.guild, before.channel, Date.now())
    if (after.channel && after.channelId !== before.channelId) refreshRoom(after.guild, after.channel, Date.now())
  })
  client.on(Events.ShardDisconnect, () => attendance.clear())
  client.on(Events.ShardReconnecting, () => attendance.clear())
  client.on(Events.GuildUnavailable, () => attendance.clear())

  async function report(guildId: string, minute: number, peers: Attendance[]) {
    for (let i = 0; i < peers.length; i += batchSize) {
      const body = JSON.stringify({ guildId, changes: { minute, attendees: peers.slice(i, i + batchSize) } })
      const post = () => fetch(endpoint, {
        method: 'POST', redirect: 'error', signal: AbortSignal.timeout(20_000),
        headers: { Authorization: 'Bearer ' + secret, 'Content-Type': 'application/json' }, body,
      }).catch(() => null)
      let response = await post()
      if (!response || response.status === 502) {
        await response?.body?.cancel().catch(() => {})
        response = await post()
      }
      if (!response?.ok) { await response?.body?.cancel().catch(() => {}); return }
      const outcome: unknown = await response.json().catch(() => null)
      if (outcome && typeof outcome === 'object' && 'enabled' in outcome && outcome.enabled === false) {
        disabledUntil.set(guildId, Date.now() + 5 * minuteMs)
        return
      }
    }
  }

  const timer = setInterval(() => {
    const now = Date.now()
    if (!client.isReady() || now - lastPulse > 30_000) attendance.clear()
    lastPulse = now
    if (!client.isReady()) return
    for (const [guildId, until] of disabledUntil) if (until <= now) disabledUntil.delete(guildId)
    const activeChannels = new Set<string>()
    for (const guild of client.guilds.cache.values()) {
      if (!guild.available) continue
      const active = new Set(guild.voiceStates.cache.map(state => state.channel).filter(channel => channel !== null))
      for (const channel of active) {
        activeChannels.add(channel.id)
        refreshRoom(guild, channel, now)
      }
    }
    attendance.retainChannels(activeChannels)
    if (sending) return
    const elapsed = attendance.collect(now)
    if (!elapsed) return
    const groups = [...elapsed.groups].filter(([guildId]) => !disabledUntil.has(guildId))
    if (!groups.length) return
    sending = true
    // Bound the total outgoing concurrency independent of the number of active guilds.
    const queue = groups.values()
    const sendNext = async () => {
      for (const [guildId, peers] of queue) await report(guildId, elapsed.minute, peers).catch(() => {})
    }
    void Promise.all([sendNext(), sendNext(), sendNext(), sendNext()]).finally(() => { sending = false })
  }, 10_000)
  timer.unref()
  return () => { clearInterval(timer); attendance.clear() }
}

import { createHash } from 'node:crypto'
import { isSnowflake } from '../../types/discord'
import { componentsV2 } from './tickets'
import { isRecord, postLimits } from './settings'

export { postLimits }

// Events, polls and giveaways posted from the dashboard. Every create request carries a requestId from
// the browser; Prism derives the Discord nonce and its duplicate check from it, so a retried or
// double-clicked request posts once.

export type PollInput = { kind: 'poll'; requestId: string; channelId: string; question: string; answers: string[]; hours: number; multiselect: boolean }
export type EventInput = {
  kind: 'event'; requestId: string; name: string; description: string; location: string | null; channelId: string | null
  startsAt: string; endsAt: string | null
}
export type GiveawayInput = { kind: 'giveaway'; requestId: string; channelId: string; prize: string; winners: number; minutes: number; requiredRoleId: string | null }
export type GiveawayAction = { kind: 'giveaway-end' | 'giveaway-reroll' | 'giveaway-cancel'; giveawayId: string }
export type CommunityPost = PollInput | EventInput | GiveawayInput | GiveawayAction

const inRange = (value: unknown, [min, max]: readonly [number, number]): value is number =>
  typeof value === 'number' && Number.isInteger(value) && value >= min && value <= max
const keys = (value: Record<string, unknown>, expected: string[]) =>
  Object.keys(value).length === expected.length && expected.every(key => key in value)
function text(value: unknown, max: number, min = 1) {
  if (typeof value !== 'string') return null
  const trimmed = value.trim()
  return trimmed.length >= min && trimmed.length <= max && !/[\u0000-\u0009\u000b-\u001f\u007f]/.test(trimmed) ? trimmed : null
}
const requestIdPattern = /^[a-z0-9-]{8,40}$/

export function parseCommunityPost(value: unknown, now = Date.now()): CommunityPost | null {
  if (!isRecord(value)) return null
  const v = value
  if (v.kind === 'giveaway-end' || v.kind === 'giveaway-reroll' || v.kind === 'giveaway-cancel') {
    return keys(v, ['kind', 'giveawayId']) && typeof v.giveawayId === 'string' && /^[1-9][0-9]{0,18}$/.test(v.giveawayId)
      ? { kind: v.kind, giveawayId: v.giveawayId } : null
  }
  if (typeof v.requestId !== 'string' || !requestIdPattern.test(v.requestId)) return null
  if (v.kind === 'poll') {
    if (!keys(v, ['kind', 'requestId', 'channelId', 'question', 'answers', 'hours', 'multiselect'])) return null
    const question = text(v.question, postLimits.question)
    const answers = Array.isArray(v.answers) && inRange(v.answers.length, postLimits.answers) ? v.answers.map(answer => text(answer, postLimits.answer)) : null
    if (!isSnowflake(v.channelId) || !question || !answers || answers.some(answer => answer === null)
      || new Set(answers.map(answer => answer!.toLowerCase())).size !== answers.length
      || !inRange(v.hours, postLimits.pollHours) || typeof v.multiselect !== 'boolean') return null
    return { kind: 'poll', requestId: v.requestId, channelId: v.channelId, question, answers: answers as string[], hours: v.hours, multiselect: v.multiselect }
  }
  if (v.kind === 'event') {
    if (!keys(v, ['kind', 'requestId', 'name', 'description', 'location', 'channelId', 'startsAt', 'endsAt'])) return null
    const name = text(v.name, postLimits.eventName)
    const description = typeof v.description === 'string' && v.description.trim() === '' ? '' : text(v.description, postLimits.eventDescription)
    const location = v.location === null ? null : text(v.location, postLimits.location)
    const starts = typeof v.startsAt === 'string' ? Date.parse(v.startsAt) : NaN
    const ends = v.endsAt === null ? null : typeof v.endsAt === 'string' ? Date.parse(v.endsAt) : NaN
    if (!name || description === null || (v.location !== null && !location) || (v.channelId !== null && !isSnowflake(v.channelId))
      // Exactly one place: an external location (which Discord requires an end time for) or a voice or stage channel.
      || (location === null) === (v.channelId === null) || (location !== null && ends === null)
      || !Number.isFinite(starts) || starts < now + 60_000 || starts > now + postLimits.eventDays * 86_400_000
      || (ends !== null && (!Number.isFinite(ends) || ends <= starts || ends > starts + 30 * 86_400_000))) return null
    return {
      kind: 'event', requestId: v.requestId, name, description, location, channelId: v.channelId as string | null,
      startsAt: new Date(starts).toISOString(), endsAt: ends === null ? null : new Date(ends).toISOString(),
    }
  }
  if (v.kind === 'giveaway') {
    if (!keys(v, ['kind', 'requestId', 'channelId', 'prize', 'winners', 'minutes', 'requiredRoleId'])) return null
    const prize = text(v.prize, postLimits.prize)
    if (!isSnowflake(v.channelId) || !prize || !inRange(v.winners, postLimits.winners) || !inRange(v.minutes, postLimits.giveawayMinutes)
      || (v.requiredRoleId !== null && !isSnowflake(v.requiredRoleId))) return null
    return { kind: 'giveaway', requestId: v.requestId, channelId: v.channelId, prize, winners: v.winners, minutes: v.minutes, requiredRoleId: v.requiredRoleId as string | null }
  }
  return null
}

export function postNonce(guildId: string, ...parts: string[]) {
  return createHash('sha256').update([guildId, ...parts].join(':')).digest('hex').slice(0, 25)
}

export function pollPayload(input: PollInput, nonce: string) {
  return {
    nonce, enforce_nonce: true, allowed_mentions: { parse: [] },
    poll: {
      question: { text: input.question }, answers: input.answers.map(answer => ({ poll_media: { text: answer } })),
      duration: input.hours, allow_multiselect: input.multiselect, layout_type: 1,
    },
  }
}

export function eventPayload(input: EventInput) {
  return input.location !== null ? {
    name: input.name, description: input.description || undefined, privacy_level: 2, entity_type: 3,
    entity_metadata: { location: input.location }, scheduled_start_time: input.startsAt, scheduled_end_time: input.endsAt,
  } : {
    name: input.name, description: input.description || undefined, privacy_level: 2, entity_type: 2,
    channel_id: input.channelId, scheduled_start_time: input.startsAt, scheduled_end_time: input.endsAt ?? undefined,
  }
}

export const giveawayPattern = /^prism:giveaway:([1-9][0-9]{0,18})$/
export const giveawayButtonId = (id: string) => `prism:giveaway:${id}`

export type GiveawayView = {
  id: string; prize: string; winners: number; endsAt: string; requiredRoleId: string | null
  status: 'running' | 'ended' | 'cancelled'; winnerIds: string[]; entries: number
}

export function giveawayPayload(giveaway: GiveawayView) {
  const ends = Math.floor(Date.parse(giveaway.endsAt) / 1000)
  const lines = [`## 🎉 ${giveaway.prize}`]
  if (giveaway.status === 'running') {
    lines.push(`Winners: ${giveaway.winners} · Ends <t:${ends}:R> (<t:${ends}:f>)`)
    if (giveaway.requiredRoleId) lines.push(`Requires <@&${giveaway.requiredRoleId}>`)
    lines.push('Press **Enter** to join. Pressing it again keeps a single entry.')
  } else if (giveaway.status === 'cancelled') {
    lines.push('This giveaway was cancelled.')
  } else {
    lines.push(giveaway.winnerIds.length ? `Winners: ${giveaway.winnerIds.map(id => `<@${id}>`).join(', ')}` : 'Ended with no eligible entries.')
    lines.push(`-# ${giveaway.entries} ${giveaway.entries === 1 ? 'entry' : 'entries'} · ended <t:${ends}:f>`)
  }
  return {
    flags: componentsV2, allowed_mentions: { parse: [] },
    components: [{ type: 17, accent_color: giveaway.status === 'running' ? 0xf0abfc : 0x64748b, components: [
      { type: 10, content: lines.join('\n') },
      { type: 1, components: [{ type: 2, style: 1, label: 'Enter', custom_id: giveawayButtonId(giveaway.id), disabled: giveaway.status !== 'running' }] },
    ] }],
  }
}

export function winnerAnnouncement(giveaway: GiveawayView, round: number, guildId: string) {
  const content = giveaway.winnerIds.length
    ? `Congratulations ${giveaway.winnerIds.map(id => `<@${id}>`).join(', ')}! You won **${giveaway.prize}**.`
    : `The giveaway for **${giveaway.prize}** ended without eligible entries.`
  return { content, nonce: postNonce(guildId, 'giveaway', giveaway.id, String(round)), enforce_nonce: true, allowed_mentions: { users: giveaway.winnerIds } }
}

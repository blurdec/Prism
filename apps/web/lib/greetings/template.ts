import { isRecord } from '../notifications/template'
import { isSnowflake } from '../../types/discord'

export const greetingKinds = ['welcome', 'goodbye', 'welcome-dm', 'boost'] as const
export type GreetingKind = typeof greetingKinds[number]

export type Greeting = {
  kind: GreetingKind
  enabled: boolean
  channelId: string
  format: 'text' | 'embed'
  body: string
  title: string
  color: string
  banner: string
  avatar: boolean
  // Welcome and goodbye only: attach a per-member card image instead of the banner (embed format).
  card: boolean
  footer: string
  ping: boolean
  includeBots: boolean
}

export function templateOptions(kind: GreetingKind) {
  if (kind === 'boost') return [
    { label: 'Simple', title: 'Thanks for boosting!', body: '{member} just boosted {server}. We now have {count} boosts 💜' },
    { label: 'Shop', title: '💎 someone boosted your server', body: '✿ {member}\n✿ จำนวนบูสต์ตอนนี้ {count} บูสต์\n✿ ขอบคุณที่ซัพพอร์ตเซิร์ฟเวอร์ของเรา' },
    { label: 'ภาษาไทย', title: 'ขอบคุณที่บูสต์นะ!', body: 'ขอบคุณ {member} ที่บูสต์ {server} 💜 ตอนนี้มี {count} บูสต์แล้ว' },
  ]
  if (kind === 'goodbye') return [
    { label: 'Simple', title: 'See you around!', body: '{username} left {server}.' },
    { label: 'Community', title: 'Thanks for being here', body: 'See you around, {username}! We have {count} members now.' },
    { label: 'ภาษาไทย', title: 'แล้วเจอกันใหม่นะ', body: 'ขอบคุณที่เคยเป็นส่วนหนึ่งของ {server} นะ {username} 🤍' },
  ]
  return [
    { label: 'Simple', title: 'Welcome to {server}', body: 'Glad you’re here, {username}!' },
    { label: 'Community', title: 'A new member just joined', body: 'Welcome, {member}! You’re member #{count} in {server}. Come say hello!' },
    { label: 'ภาษาไทย', title: 'ยินดีต้อนรับสู่ {server}', body: 'สวัสดี {member} ✨ แวะอ่านกฎแล้วมาทักทายกันได้เลย!' },
    { label: 'ใครเชิญมา', title: '', body: '🐰 · ใครเข้ามา · {member}\n🐰 · เชิญจาก · {inviter}\n🐰 · จำนวนการเชิญ · {invites}' },
  ]
}

export function defaultGreeting(kind: GreetingKind): Greeting {
  const { title, body } = templateOptions(kind)[0]!
  return { kind, enabled: false, channelId: '', format: 'embed', body, title, color: '#a5a1ff',
    banner: '', avatar: true, card: false, footer: '', ping: false, includeBots: false }
}

export function isGreetingKind(value: unknown): value is GreetingKind {
  return greetingKinds.some(kind => kind === value)
}

function bounded(value: unknown, limit: number): value is string {
  return typeof value === 'string' && value.length <= limit
}

function safeBanner(value: string) {
  if (!value) return true
  try {
    const url = new URL(value)
    return url.protocol === 'https:' && !url.username && !url.password
  } catch { return false }
}

export function parseGreeting(value: unknown): Greeting | null {
  if (!isRecord(value) || !isGreetingKind(value.kind)
    || typeof value.enabled !== 'boolean' || typeof value.includeBots !== 'boolean'
    || typeof value.avatar !== 'boolean' || typeof value.ping !== 'boolean' || (value.card !== undefined && typeof value.card !== 'boolean')
    || (value.format !== 'text' && value.format !== 'embed')
    || (value.channelId !== '' && !isSnowflake(value.channelId))
    || !bounded(value.body, 1000) || !value.body.trim() || !bounded(value.title, 120)
    || !bounded(value.footer, 120) || !bounded(value.banner, 500) || !safeBanner(value.banner)
    || typeof value.color !== 'string' || !/^#[0-9a-f]{6}$/i.test(value.color)) return null
  if (value.enabled && value.kind !== 'welcome-dm' && !value.channelId) return null
  return {
    kind: value.kind, enabled: value.enabled, format: value.format, body: value.body.trim(), title: value.title.trim(),
    color: value.color, footer: value.footer.trim(), banner: value.banner, avatar: value.avatar,
    card: value.kind !== 'welcome-dm' && value.kind !== 'boost' && value.card === true,
    channelId: value.kind === 'welcome-dm' ? '' : value.channelId,
    ping: (value.kind === 'welcome' || value.kind === 'boost') && value.ping, includeBots: value.kind !== 'welcome-dm' && value.kind !== 'boost' && value.includeBots,
  }
}

export type GreetingMember = {
  userId: string
  username: string
  server: string
  count: number
  avatar: string
  // Welcome only, when invite tracking matched the join: who invited them and their total joins.
  inviterId?: string | null
  invites?: number | null
}

function escapeMarkdown(value: string) {
  return value.replace(/[\\`*_~|<>\[\]#!]/g, '\\$&')
}

function render(text: string, member: GreetingMember, ping: boolean) {
  return text.replace(/\{(member|username|server|count|inviter|invites)\}/g, (_, token: string) => {
    if (token === 'inviter') return member.inviterId ? '<@' + member.inviterId + '>' : 'ไม่ทราบ'
    if (token === 'invites') return member.invites ? String(member.invites) : '-'
    if (token === 'member' && ping) return '<@' + member.userId + '>'
    if (token === 'server') return escapeMarkdown(member.server)
    if (token === 'count') return String(member.count)
    return escapeMarkdown(member.username)
  })
}

function clip(text: string, size: number) {
  return text.slice(0, size).replace(/[\uD800-\uDBFF]$/, '')
}

// cardImage: a signed card URL from lib/greetings/card, used when the rule turns the card on.
export function greetingPayload(rule: Greeting, member: GreetingMember, nonce: string, cardImage?: string | null) {
  const canPing = (rule.kind === 'welcome' || rule.kind === 'boost') && rule.ping
  const allowed_mentions = { parse: [], users: canPing ? [member.userId] : [] }
  const base = { allowed_mentions, nonce, enforce_nonce: true }
  if (rule.format === 'text') {
    return { ...base, content: clip(render(rule.body, member, canPing), 2000) }
  }
  return {
    ...base,
    ...(canPing && rule.body.includes('{member}') ? { content: '<@' + member.userId + '>' } : {}),
    embeds: [{
      ...(rule.title.trim() ? { title: clip(render(rule.title, member, false), 256) } : {}),
      description: clip(render(rule.body, member, false), 4096),
      color: Number.parseInt(rule.color.slice(1), 16),
      ...(rule.avatar && member.avatar && !(rule.card && cardImage) ? { thumbnail: { url: member.avatar } } : {}),
      ...(rule.card && cardImage ? { image: { url: cardImage } } : rule.banner ? { image: { url: rule.banner } } : {}),
      ...(rule.footer ? { footer: { text: clip(render(rule.footer, member, false), 512) } } : {}),
    }],
  }
}

// Last delivery result per greeting, kept so admins can see why a message did not arrive. No member data is stored.
export const deliveryOutcomes = ['sent', 'dm-closed', 'missing-access', 'channel-missing', 'rate-limited', 'failed'] as const
export type DeliveryOutcome = typeof deliveryOutcomes[number]
export type GreetingDelivery = { at: string; outcome: DeliveryOutcome }

/** Maps a Discord response (HTTP status and JSON error code) to a delivery outcome. */
export function deliveryOutcome(status: number, code?: unknown): DeliveryOutcome {
  if (status >= 200 && status < 300) return 'sent'
  if (code === 50007) return 'dm-closed'
  if (status === 404 || code === 10003) return 'channel-missing'
  if (status === 403 || code === 50001 || code === 50013) return 'missing-access'
  if (status === 429) return 'rate-limited'
  return 'failed'
}

export function parseDelivery(value: unknown): GreetingDelivery | null {
  if (!isRecord(value) || typeof value.at !== 'string' || Number.isNaN(Date.parse(value.at))
    || !deliveryOutcomes.some(outcome => outcome === value.outcome)) return null
  return { at: value.at, outcome: value.outcome as DeliveryOutcome }
}

/** Copies a saved announcement preset into a greeting. Text longer than the greeting limits is cut. */
export function greetingFromEmbed(rule: Greeting, embed: { content: string; title: string; description: string; color: string }) {
  const body = (embed.description.trim() || embed.content.trim())
  const title = embed.title.trim()
  const clipped = body.length > 1000 || title.length > 120
  const next: Greeting = {
    ...rule, format: 'embed', title: clip(title, 120), body: clip(body, 1000) || rule.body,
    color: /^#[0-9a-f]{6}$/i.test(embed.color) ? embed.color : rule.color,
  }
  return { rule: next, clipped }
}

import { createHmac, timingSafeEqual } from 'node:crypto'

// Per-member welcome and goodbye card images. Discord fetches the image from a signed URL, so
// the card route renders only data that Prism signed and cannot be used to render arbitrary text.

export type CardData = {
  kind: 'welcome' | 'goodbye'
  username: string
  server: string
  count: number
  avatar: string
  color: string
}

const avatarPattern = /^https:\/\/cdn\.discordapp\.com\/(?:avatars\/\d{17,20}\/(?:a_)?[a-f0-9]{32}|embed\/avatars\/\d)\.(?:png|webp|gif)(?:\?size=\d{2,4})?$/

function key(secret: string) {
  return createHmac('sha256', secret).update('prism-greeting-card-v1').digest()
}

function sign(secret: string, payload: string) {
  return createHmac('sha256', key(secret)).update(payload).digest('base64url')
}

function clip(value: string, size: number) {
  return [...value.replace(/[\x00-\x1f\x7f​-‏‪-‮⁦-⁩]/g, '').trim()].slice(0, size).join('')
}

export function normalizeCard(data: CardData): CardData | null {
  const username = clip(data.username, 32)
  const server = clip(data.server, 60)
  if (!username || !server || !Number.isSafeInteger(data.count) || data.count < 0 || data.count > 10_000_000
    || (data.kind !== 'welcome' && data.kind !== 'goodbye') || !/^#[0-9a-f]{6}$/i.test(data.color)) return null
  // Only Discord CDN avatars are fetched by the renderer; anything else falls back to the default avatar.
  // PNG at a fixed size: the image renderer reliably decodes PNG, and Discord serves every avatar as PNG.
  const avatar = avatarPattern.test(data.avatar) ? data.avatar.replace(/\.(?:png|webp|gif)(?:\?size=\d+)?$/, '.png?size=256') : 'https://cdn.discordapp.com/embed/avatars/0.png'
  return { kind: data.kind, username, server, count: data.count, avatar, color: data.color.toLowerCase() }
}

export function cardUrl(origin: string, secret: string, data: CardData) {
  const card = normalizeCard(data)
  if (!card) return null
  const payload = Buffer.from(JSON.stringify([card.kind, card.username, card.server, card.count, card.avatar, card.color])).toString('base64url')
  return `${origin}/api/cards/greeting?d=${payload}&s=${sign(secret, payload)}`
}

export function readCard(params: URLSearchParams, secret: string): CardData | null {
  const payload = params.get('d')
  const signature = params.get('s')
  if (!payload || !signature || payload.length > 1200 || !/^[\w-]+$/.test(payload) || !/^[\w-]{43}$/.test(signature)) return null
  const expected = Buffer.from(sign(secret, payload))
  const given = Buffer.from(signature)
  if (expected.length !== given.length || !timingSafeEqual(expected, given)) return null
  try {
    const value: unknown = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8'))
    if (!Array.isArray(value) || value.length !== 6) return null
    const [kind, username, server, count, avatar, color] = value
    if (typeof username !== 'string' || typeof server !== 'string' || typeof count !== 'number' || typeof avatar !== 'string' || typeof color !== 'string') return null
    return normalizeCard({ kind, username, server, count, avatar, color })
  } catch {
    return null
  }
}

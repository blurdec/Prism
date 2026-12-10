import { createHmac, timingSafeEqual } from 'node:crypto'
import { levelThemeIds, type LevelThemeId } from './level-themes'

// The level-up picture. Discord fetches it from a signed URL, so the renderer only draws data Prism signed.

export type LevelImage = { name: string; server: string; level: number; xp: number; avatar: string; theme: LevelThemeId; color: string; background: string }

const avatarPattern = /^https:\/\/cdn\.discordapp\.com\/(?:guilds\/\d{17,20}\/users\/\d{17,20}\/avatars\/(?:a_)?[a-f0-9]{32}|avatars\/\d{17,20}\/(?:a_)?[a-f0-9]{32}|embed\/avatars\/\d)\.(?:png|webp|gif)(?:\?size=\d{2,4})?$/
const defaultAvatar = 'https://cdn.discordapp.com/embed/avatars/0.png'

const key = (secret: string) => createHmac('sha256', secret).update('prism-level-card-v1').digest()
const sign = (secret: string, payload: string) => createHmac('sha256', key(secret)).update(payload).digest('base64url')
const clip = (value: string, size: number) => [...value.replace(/[\x00-\x1f\x7f​-‏‪-‮⁦-⁩]/g, '').trim()].slice(0, size).join('')

/** An https link Prism may fetch for the background: no credentials, no IP addresses, no local names. */
export function publicImageUrl(value: string) {
  if (!value || value.length > 500) return false
  try {
    const url = new URL(value)
    const host = url.hostname.toLowerCase()
    return url.protocol === 'https:' && !url.username && !url.password && !url.port && host.includes('.')
      && !/^[\d.]+$/.test(host) && !host.includes(':') && !host.startsWith('[') && !/(^|\.)(localhost|local|internal|lan|home|arpa)$/.test(host)
  } catch {
    return false
  }
}

export function normalizeLevelImage(data: LevelImage): LevelImage | null {
  const name = clip(data.name, 32), server = clip(data.server, 60)
  if (!name || !server || !Number.isSafeInteger(data.level) || data.level < 1 || data.level > 1000 || !Number.isSafeInteger(data.xp) || data.xp < 0
    || !(levelThemeIds as string[]).includes(data.theme) || !/^#[0-9a-f]{6}$/i.test(data.color)) return null
  const avatar = avatarPattern.test(data.avatar) ? data.avatar.replace(/\.(?:png|webp|gif)(?:\?size=\d+)?$/, '.png?size=256') : defaultAvatar
  return { name, server, level: data.level, xp: data.xp, avatar, theme: data.theme, color: data.color.toLowerCase(), background: publicImageUrl(data.background) ? data.background : '' }
}

export function levelImageUrl(origin: string, secret: string, data: LevelImage) {
  const card = normalizeLevelImage(data)
  if (!card) return null
  const payload = Buffer.from(JSON.stringify([card.name, card.server, card.level, card.xp, card.avatar, card.theme, card.color, card.background])).toString('base64url')
  return `${origin}/api/cards/level?d=${payload}&s=${sign(secret, payload)}`
}

export function readLevelImage(params: URLSearchParams, secret: string): LevelImage | null {
  const payload = params.get('d'), signature = params.get('s')
  if (!payload || !signature || payload.length > 2400 || !/^[\w-]+$/.test(payload) || !/^[\w-]{43}$/.test(signature)) return null
  const expected = Buffer.from(sign(secret, payload)), given = Buffer.from(signature)
  if (expected.length !== given.length || !timingSafeEqual(expected, given)) return null
  try {
    const value: unknown = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8'))
    if (!Array.isArray(value) || value.length !== 8) return null
    const [name, server, level, xp, avatar, theme, color, background] = value
    if ([name, server, avatar, theme, color, background].some(item => typeof item !== 'string') || typeof level !== 'number' || typeof xp !== 'number') return null
    return normalizeLevelImage({ name, server, level, xp, avatar, theme, color, background })
  } catch {
    return null
  }
}

/** Downloads an admin's background picture as a data URL: PNG or JPEG, at most 4 MB, within 4 seconds, no redirects. */
export async function backgroundData(url: string, fetcher: typeof fetch = fetch) {
  if (!publicImageUrl(url)) return null
  try {
    const response = await fetcher(url, { redirect: 'error', signal: AbortSignal.timeout(4000), headers: { accept: 'image/png,image/jpeg' } })
    const type = response.headers.get('content-type')?.split(';')[0]?.trim().toLowerCase()
    const size = Number(response.headers.get('content-length') ?? 0)
    if (!response.ok || (type !== 'image/png' && type !== 'image/jpeg') || size > 4_000_000) return null
    const bytes = Buffer.from(await response.arrayBuffer())
    return bytes.length > 4_000_000 ? null : `data:${type};base64,${bytes.toString('base64')}`
  } catch {
    return null
  }
}

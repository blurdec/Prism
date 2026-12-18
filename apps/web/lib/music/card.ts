import type { MessageEmbed } from '../../types/discord'

// The Music Worker answers a /play that started or queued a track with JSON (see withCard in apps/voice-worker),
// drawn here as a card: artwork, title, artist, length and queue position. No ads, no extra links.
export const musicAccent = 0xb99af7
const artworkHosts = ['sndcdn.com', 'ytimg.com', 'scdn.co', 'spotifycdn.com', 'mzstatic.com']

type Card = { title: string; artist: string | null; durationMs: number | null; artworkUrl: string | null; position: number }

function artwork(value: unknown) {
  if (typeof value !== 'string' || value.length > 512) return null
  try {
    const url = new URL(value)
    return url.protocol === 'https:' && !url.port && artworkHosts.some(host => url.hostname === host || url.hostname.endsWith('.' + host)) ? url.href : null
  } catch {
    return null
  }
}

/** Reads the worker's reply. Returns null for plain text replies (errors, queue, skip ...). */
export function readMusicCard(result: string): { card: Card; message: string } | null {
  if (!result.startsWith('{"card"')) return null
  try {
    const { card, message } = JSON.parse(result) as { card?: Record<string, unknown>; message?: unknown }
    if (!card || typeof card.title !== 'string' || !card.title.trim() || typeof message !== 'string') return null
    const position = Number.isInteger(card.position) && (card.position as number) >= 0 && (card.position as number) <= 20 ? card.position as number : 0
    const durationMs = Number.isSafeInteger(card.durationMs) && (card.durationMs as number) > 0 ? card.durationMs as number : null
    return {
      message,
      card: { title: card.title.slice(0, 150), artist: typeof card.artist === 'string' && card.artist.trim() ? card.artist.slice(0, 100) : null, durationMs, artworkUrl: artwork(card.artworkUrl), position },
    }
  } catch {
    return null
  }
}

export function duration(ms: number) {
  const total = Math.floor(ms / 1_000)
  const hours = Math.floor(total / 3_600)
  const minutes = Math.floor(total % 3_600 / 60)
  const seconds = String(total % 60).padStart(2, '0')
  return hours ? `${hours}:${String(minutes).padStart(2, '0')}:${seconds}` : `${minutes}:${seconds}`
}

const clean = (value: string) => value.replace(/([\\*_`~|>[\]()#-])/g, '\\$1')

const brand = 'https://prism-bot-community.vercel.app/brand'

/** Same look as the bot's room card: Prism's avatar and colour, the song large, the cover art big underneath. */
export function musicCardEmbed(card: Card, locale: 'th' | 'en', userId: string): MessageEmbed {
  const t = (th: string, en: string) => locale === 'th' ? th : en
  const heading = card.position === 0 ? t('กำลังเล่น · Now playing', 'Now playing') : t(`เพิ่มเข้าคิวแล้ว · ลำดับที่ ${card.position}`, `Added to queue · #${card.position}`)
  const facts = [card.artist ? `**${clean(card.artist)}**` : null, card.durationMs ? `\`${duration(card.durationMs)}\`` : null].filter(Boolean).join('  ·  ')
  return {
    author: { name: heading, icon_url: `${brand}/prism-avatar.webp` }, title: clean(card.title).slice(0, 256), color: musicAccent,
    description: [facts, `${t('ขอโดย', 'Requested by')} <@${userId}>`].filter(Boolean).join('\n'),
    image: { url: card.artworkUrl ?? `${brand}/prism-music-banner.webp` },
    footer: { text: t('Prism Music · พิมพ์ชื่อเพลงในห้องเพลงเพื่อเพิ่มคิว', 'Prism Music · Type a song name in the music room to queue it'), icon_url: `${brand}/prism-avatar.webp` },
  }
}

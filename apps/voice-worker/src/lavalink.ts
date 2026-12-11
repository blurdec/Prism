import type { Moodenglink, Node, Track as PlayerTrack } from 'moodenglink'
import type { Track as CatalogTrack } from './catalog.js'

export const minimumLavalinkVersion = '4.2.2'
export type PlaybackTrack = { title: string; encoded: string; artist?: string; durationMs?: number; artworkUrl?: string }

// Artwork comes from the node; show it only from the music services' own image hosts, over HTTPS.
const artworkHosts = ['sndcdn.com', 'ytimg.com', 'scdn.co', 'spotifycdn.com', 'mzstatic.com']
function trackArtwork(value: string | undefined) {
  if (!value || value.length > 512) return undefined
  try {
    const url = new URL(value)
    if (url.protocol === 'https:' && artworkHosts.some(host => url.hostname === host || url.hostname.endsWith('.' + host))
      && !url.port && !url.username && !url.password) return url.href
  } catch {
    // Invalid artwork does not affect playback.
  }
  return undefined
}

export function supportsDAVE(version: string) {
  const match = /^4\.(\d+)\.(\d+)$/.exec(version.trim())
  if (!match) return false
  const minor = Number(match[1])
  const patch = Number(match[2])
  return Number.isSafeInteger(minor) && Number.isSafeInteger(patch) && (minor > 2 || (minor === 2 && patch >= 2))
}

export async function assertLavalinkVersion(origin: URL, password: string) {
  const response = await fetch(new URL('/v4/info', origin), {
    headers: { Authorization: password },
    redirect: 'error',
    signal: AbortSignal.timeout(5_000),
  })
  if (!response.ok) throw new Error('Check the Lavalink URL and password before starting Prism Music.')
  const info = await response.json() as { version?: { semver?: unknown } }
  if (typeof info?.version?.semver !== 'string' || !supportsDAVE(info.version.semver)) {
    throw new Error('Set up a stable Lavalink 4.2.2+ node before starting Prism Music.')
  }
}

// Links Prism passes to Lavalink. Only these music sites, so a link can never point the node at another host.
// Spotify and Apple Music links need the LavaSrc plugin on the node, YouTube the youtube-source plugin.
const linkHosts = ['youtube.com', 'www.youtube.com', 'm.youtube.com', 'music.youtube.com', 'youtu.be',
  'open.spotify.com', 'music.apple.com', 'soundcloud.com', 'www.soundcloud.com', 'm.soundcloud.com', 'on.soundcloud.com']

/**
 * Shortens a music link to what the player needs, so long share links fit the 200-character limit.
 * Apple Music puts the album name in the path; a Thai name is percent-encoded into hundreds of characters
 * that LavaSrc's link pattern does not accept, so the name is dropped and only the ids are kept.
 * Anything that is not a link to a known music site is returned unchanged.
 */
export function shortMusicLink(text: string) {
  const trimmed = text.trim()
  if (!/^https?:\/\/\S+$/i.test(trimmed)) return text
  try {
    const url = new URL(trimmed)
    const host = url.hostname.toLowerCase()
    const keep = (names: string[]) => {
      const params = new URLSearchParams()
      for (const name of names) { const value = url.searchParams.get(name); if (value) params.set(name, value) }
      url.search = params.toString()
    }
    url.hash = ''
    if (host === 'music.apple.com') {
      const parts = url.pathname.split('/').filter(Boolean)
      const typeAt = parts.findIndex(part => ['album', 'playlist', 'artist', 'song', 'music-video'].includes(part))
      if (typeAt >= 0 && parts.length > typeAt + 2) url.pathname = '/' + [...parts.slice(0, typeAt + 1), parts[parts.length - 1]].join('/')
      keep(['i'])
    } else if (host === 'open.spotify.com') {
      url.pathname = url.pathname.replace(/^\/intl-[a-z]{2}(?:-[a-z]{2})?(?=\/)/i, '')
      keep([])
    } else if (['youtube.com', 'www.youtube.com', 'm.youtube.com', 'music.youtube.com'].includes(host)) {
      keep(['v', 'list'])
    } else if (host === 'youtu.be') {
      keep(['list'])
    } else if (['soundcloud.com', 'www.soundcloud.com', 'm.soundcloud.com', 'on.soundcloud.com'].includes(host)) {
      keep([])
    } else {
      return text
    }
    return url.href
  } catch {
    return text
  }
}

export function musicLink(query: string) {
  const trimmed = shortMusicLink(query.trim())
  if (trimmed.length > 200 || !/^https?:\/\//i.test(trimmed)) return null
  try {
    const url = new URL(trimmed)
    if (!linkHosts.includes(url.hostname.toLowerCase()) || url.port || url.username || url.password) return null
    url.protocol = 'https:'
    return url.href
  } catch {
    return null
  }
}

/** What Prism asks Lavalink for, in order: a supported link as is, or a title searched on YouTube, then SoundCloud. */
export function searchIdentifiers(query: string) {
  const link = musicLink(query)
  if (link) return [link]
  // The source prefix is ours, so text like "ytsearch:" or a path stays part of the search words.
  const words = query.replace(/[\p{C}]/gu, ' ').replace(/\s+/g, ' ').trim()
  if (!words || words.length > 200 || /^[a-z]+:\/\//i.test(words) || !/[\p{L}\p{N}]/u.test(words)) return []
  return [`ytsearch:${words}`, `scsearch:${words}`]
}

// The raw Lavalink v4 track shape Prism reads. Checked at runtime because it comes from the node.
type LavalinkTrack = {
  encoded?: unknown
  info?: { title?: unknown; author?: unknown; length?: unknown; sourceName?: unknown; isStream?: unknown; artworkUrl?: unknown }
}
const textOf = (value: unknown) => typeof value === 'string' ? value : undefined

function pickTrack(result: { loadType?: unknown; data?: unknown } | undefined): LavalinkTrack | undefined {
  const playable = (item: LavalinkTrack | undefined) => typeof item?.encoded === 'string' && item.encoded && item.info?.isStream !== true
  if (result?.loadType === 'track') return playable(result.data as LavalinkTrack) ? result.data as LavalinkTrack : undefined
  if (result?.loadType === 'search' && Array.isArray(result.data)) return (result.data as LavalinkTrack[]).find(playable)
  if (result?.loadType === 'playlist') {
    // A playlist or album link plays its chosen song (?v= in a YouTube playlist link), or else its first one.
    const playlist = result.data as { info?: { selectedTrack?: unknown }; tracks?: LavalinkTrack[] } | undefined
    const tracks = Array.isArray(playlist?.tracks) ? playlist.tracks : []
    const selected = playlist?.info?.selectedTrack
    const chosen = typeof selected === 'number' && selected >= 0 ? tracks[selected] : undefined
    return playable(chosen) ? chosen : tracks.find(playable)
  }
  return undefined
}

export async function resolveTrack(node: Node, query: string, catalogTrack: CatalogTrack | undefined): Promise<PlaybackTrack | null> {
  let track: LavalinkTrack | undefined
  if (catalogTrack) {
    // loadTracks takes the identifier as is: no search prefix or URL handling is added by the client.
    const result = await node.rest.loadTracks(catalogTrack.path)
    if (result?.loadType === 'track' && (result.data as LavalinkTrack)?.info?.sourceName === 'local') track = result.data as LavalinkTrack
  } else {
    for (const identifier of searchIdentifiers(query)) {
      // A node without the YouTube plugin answers a ytsearch with an error: fall through to SoundCloud.
      track = pickTrack(await node.rest.loadTracks(identifier).catch(() => undefined))
      if (track) break
    }
  }
  if (typeof track?.encoded !== 'string' || !track.encoded) return null
  const info = track.info ?? {}
  const title = catalogTrack?.title ?? (textOf(info.title)?.replace(/[\p{C}]/gu, '').trim().slice(0, 150) || 'Untitled track')
  const artist = textOf(info.author)?.replace(/[\p{C}]/gu, '').trim().slice(0, 100)
  const durationMs = info.length
  const artworkUrl = catalogTrack ? undefined : trackArtwork(textOf(info.artworkUrl))
  return {
    title, encoded: track.encoded,
    ...(artist && { artist }),
    ...(typeof durationMs === 'number' && Number.isSafeInteger(durationMs) && durationMs > 0 && { durationMs }),
    ...(artworkUrl && { artworkUrl }),
  }
}

/** The track object the player sends to Lavalink: the encoded track plus Prism's request ID as user data. */
export function playerTrack(track: PlaybackTrack, requestId: string): PlayerTrack {
  return {
    encoded: track.encoded, title: track.title, author: track.artist ?? '', duration: track.durationMs ?? 0, identifier: '',
    uri: null, artworkUrl: track.artworkUrl ?? null, isrc: null, sourceName: '', isSeekable: true, isStream: false, position: 0,
    pluginInfo: {}, userData: { prismRequestId: requestId },
  }
}

export function trackHasRequest(track: object, id: string) {
  if (!('userData' in track)) return false
  const { userData } = track
  return typeof userData === 'object' && userData !== null && 'prismRequestId' in userData && userData.prismRequestId === id
}

export function closeLavalink(manager: Moodenglink) {
  // destroy() stops reconnecting and removes the node, so an intentional close is not treated as a drop.
  for (const node of [...manager.nodes.values()]) node.destroy()
}

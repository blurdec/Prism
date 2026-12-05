import type { Moodenglink, Node, Track as PlayerTrack } from 'moodenglink'
import type { Track as CatalogTrack } from './catalog.js'

export const minimumLavalinkVersion = '4.2.2'
export type PlaybackTrack = { title: string; encoded: string; artist?: string; durationMs?: number; artworkUrl?: string }

function soundCloudArtwork(value: string | undefined) {
  if (!value || value.length > 512) return undefined
  try {
    const url = new URL(value)
    if (url.protocol === 'https:' && url.hostname.endsWith('.sndcdn.com') && !url.port && !url.username && !url.password) return url.href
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

export function searchIdentifier(query: string) {
  // Add the source prefix ourselves. Never send direct links or arbitrary Lavalink identifiers.
  const trimmed = query.trim()
  return trimmed.length <= 120 && /^[\p{L}\p{N}\p{M} .,'’"&()!?+_-]+$/u.test(trimmed)
    && /[\p{L}\p{N}]/u.test(trimmed) ? `scsearch:${trimmed}` : null
}

// The raw Lavalink v4 track shape Prism reads. Checked at runtime because it comes from the node.
type LavalinkTrack = {
  encoded?: unknown
  info?: { title?: unknown; author?: unknown; length?: unknown; sourceName?: unknown; isStream?: unknown; artworkUrl?: unknown }
}
const textOf = (value: unknown) => typeof value === 'string' ? value : undefined

export async function resolveTrack(node: Node, query: string, catalogTrack: CatalogTrack | undefined): Promise<PlaybackTrack | null> {
  const identifier = catalogTrack?.path ?? searchIdentifier(query)
  if (!identifier) return null

  // loadTracks takes the identifier as is: no search prefix or URL handling is added by the client.
  const result = await node.rest.loadTracks(identifier)
  let track: LavalinkTrack | undefined
  if (catalogTrack && result?.loadType === 'track' && (result.data as LavalinkTrack)?.info?.sourceName === 'local') {
    track = result.data as LavalinkTrack
  } else if (!catalogTrack && result?.loadType === 'search' && Array.isArray(result.data)) {
    track = (result.data as LavalinkTrack[]).find(item => item?.info?.sourceName === 'soundcloud' && item.info.isStream !== true)
  }
  if (typeof track?.encoded !== 'string' || !track.encoded) return null
  const info = track.info ?? {}
  const title = catalogTrack?.title ?? (textOf(info.title)?.replace(/[\p{C}]/gu, '').trim().slice(0, 150) || 'SoundCloud track')
  const artist = textOf(info.author)?.replace(/[\p{C}]/gu, '').trim().slice(0, 100)
  const durationMs = info.length
  const artworkUrl = catalogTrack ? undefined : soundCloudArtwork(textOf(info.artworkUrl))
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

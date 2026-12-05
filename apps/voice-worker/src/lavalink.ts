import { LoadType, type Node, type Shoukaku, type Track as LavalinkTrack } from 'shoukaku'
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

export async function resolveTrack(node: Node, query: string, catalogTrack: CatalogTrack | undefined): Promise<PlaybackTrack | null> {
  const identifier = catalogTrack?.path ?? searchIdentifier(query)
  if (!identifier) return null

  const result = await node.rest.resolve(identifier)
  let track: LavalinkTrack | undefined
  if (catalogTrack && result?.loadType === LoadType.TRACK && result.data.info.sourceName === 'local') {
    track = result.data
  } else if (!catalogTrack && result?.loadType === LoadType.SEARCH) {
    track = result.data.find(item => item.info.sourceName === 'soundcloud' && !item.info.isStream)
  }
  if (typeof track?.encoded !== 'string' || !track.encoded) return null
  const title = catalogTrack?.title ?? (track.info.title?.replace(/[\p{C}]/gu, '').trim().slice(0, 150) || 'SoundCloud track')
  const artist = track.info.author?.replace(/[\p{C}]/gu, '').trim().slice(0, 100)
  const durationMs = track.info.length
  const artworkUrl = catalogTrack ? undefined : soundCloudArtwork(track.info.artworkUrl)
  return {
    title, encoded: track.encoded,
    ...(artist && { artist }),
    ...(Number.isSafeInteger(durationMs) && durationMs > 0 && { durationMs }),
    ...(artworkUrl && { artworkUrl }),
  }
}

export function trackHasRequest(track: object, id: string) {
  if (!('userData' in track)) return false
  const { userData } = track
  return typeof userData === 'object' && userData !== null && 'prismRequestId' in userData && userData.prismRequestId === id
}

export function closeLavalink(manager: Shoukaku) {
  manager.options.reconnectTries = 0
  for (const [name, node] of manager.nodes) {
    // Shoukaku 4.3 treats an intentional socket close like a dropped connection.
    node.ws?.removeAllListeners('close')
    manager.removeNode(name)
  }
}

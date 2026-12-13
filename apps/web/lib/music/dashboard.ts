import { isSnowflake } from '../../types/discord'

// Dashboard → Music: queue controls and saved playlists. Requests go through prism.music_commands with
// origin = 'dashboard'; the Music Worker answers with the message and a queue snapshot as JSON.
export const dashboardMusicActions = ['queue', 'skip', 'pause', 'resume', 'stop', 'shuffle', 'clear', 'remove', 'volume', 'play', 'playlist'] as const
export type DashboardMusicAction = (typeof dashboardMusicActions)[number]
export type DashboardMusicRequest = { action: DashboardMusicAction; query: string | null; position: number | null }
export type MusicSnapshot = { message: string; current: { title: string } | null; paused: boolean; volume: number | null; waiting: string[]; waitingCount: number }
export type Playlist = { id: string; name: string; tracks: string[]; updatedAt: string }
export const playlistLimits = { playlists: 20, name: 50, tracks: 25, track: 200 } as const

const record = (value: unknown): value is Record<string, unknown> => value !== null && typeof value === 'object' && !Array.isArray(value)
const clean = (value: string) => value.trim().replace(/\s+/g, ' ')

export function parseDashboardMusic(value: unknown): DashboardMusicRequest | null {
  if (!record(value) || value.kind !== 'control' || !dashboardMusicActions.some(action => action === value.action)) return null
  const action = value.action as DashboardMusicAction
  const keys = Object.keys(value).sort().join(',')
  if (action === 'play') {
    const query = typeof value.query === 'string' ? clean(value.query) : ''
    return keys === 'action,kind,query' && query && query.length <= playlistLimits.track && !/[\u0000-\u001f\u007f]/.test(query) ? { action, query, position: null } : null
  }
  if (action === 'playlist') return keys === 'action,kind,playlistId' && typeof value.playlistId === 'string' && /^[1-9][0-9]{0,15}$/.test(value.playlistId)
    ? { action, query: value.playlistId, position: null } : null
  if (action === 'volume') return keys === 'action,kind,position' && Number.isInteger(value.position) && (value.position as number) >= 0 && (value.position as number) <= 100
    ? { action, query: null, position: value.position as number } : null
  if (action === 'remove') return keys === 'action,kind,position' && Number.isInteger(value.position) && (value.position as number) >= 1 && (value.position as number) <= 20
    ? { action, query: null, position: value.position as number } : null
  return keys === 'action,kind' ? { action, query: null, position: null } : null
}

export type PlaylistChange = { kind: 'save'; id: string | null; name: string; tracks: string[] } | { kind: 'delete'; id: string }

export function parsePlaylistChange(value: unknown): PlaylistChange | null {
  if (!record(value)) return null
  if (value.kind === 'delete') return Object.keys(value).length === 2 && typeof value.id === 'string' && /^[1-9][0-9]{0,15}$/.test(value.id) ? { kind: 'delete', id: value.id } : null
  if (value.kind !== 'save' || Object.keys(value).length !== 4 || !(value.id === null || (typeof value.id === 'string' && /^[1-9][0-9]{0,15}$/.test(value.id)))) return null
  const name = typeof value.name === 'string' ? clean(value.name) : ''
  if (!name || name.length > playlistLimits.name || /[\u0000-\u001f\u007f]/.test(name) || !Array.isArray(value.tracks)) return null
  const tracks = value.tracks.map(track => typeof track === 'string' ? clean(track) : '').filter(Boolean)
  if (tracks.length !== value.tracks.length || !tracks.length || tracks.length > playlistLimits.tracks
    || tracks.some(track => track.length > playlistLimits.track || /[\u0000-\u001f\u007f]/.test(track))) return null
  return { kind: 'save', id: value.id, name, tracks }
}

export function parseMusicSnapshot(text: string | null): MusicSnapshot | null {
  if (!text) return null
  let value: unknown
  try { value = JSON.parse(text) } catch { return null }
  if (!record(value) || typeof value.message !== 'string' || typeof value.paused !== 'boolean' || !Array.isArray(value.waiting)
    || !value.waiting.every(item => typeof item === 'string') || typeof value.waitingCount !== 'number'
    || !(value.current === null || (record(value.current) && typeof value.current.title === 'string'))
    || !(value.volume === null || typeof value.volume === 'number')) return null
  return value as MusicSnapshot
}

// Dashboard rows need an ID in the same shape as an interaction ID.
export function dashboardRequestId(random: () => number = Math.random) {
  let id = String(1 + Math.floor(random() * 9))
  while (id.length < 19) id += String(Math.floor(random() * 10))
  return isSnowflake(id) ? id : '1000000000000000000'
}

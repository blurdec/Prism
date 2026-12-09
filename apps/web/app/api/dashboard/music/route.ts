import type { NextRequest } from 'next/server'
import { readMusicEnabled } from '@/lib/dashboard/database'
import { createSettingsRateLimiter } from '@/lib/dashboard/settings-request'
import { audit } from '@/lib/community/database'
import { parseDashboardMusic, parsePlaylistChange } from '@/lib/music/dashboard'
import { deletePlaylist, listPlaylists, runDashboardMusic, savePlaylist } from '@/lib/music/dashboard-server'
import { authorize, fail, json } from '@/lib/safety/request'
import { discordFailureResponse } from '@/lib/dashboard/discord'

export const runtime = 'nodejs'
export const maxDuration = 30
const reads = createSettingsRateLimiter(30, 60_000, 1024)
const writes = createSettingsRateLimiter(20, 60_000, 1024)
const invalid = 'Choose a music action, or a playlist name with 1 to 25 songs.'
const valid = (changes: unknown) => parseDashboardMusic(changes) || parsePlaylistChange(changes) ? null : invalid

// Music needs Manage Server (no Prism Manager module): the Music Worker checks the same permission again.
export async function GET(request: NextRequest) {
  const auth = await authorize(request, false, reads)
  if (auth instanceof Response) return auth
  try {
    const [enabled, playlists] = await Promise.all([readMusicEnabled(auth.config, auth.guildId), listPlaylists(auth.config, auth.guildId)])
    return json({ enabled, playlists: playlists ?? [], databaseAvailable: playlists !== null })
  } catch (error) {
    return discordFailureResponse(error) ?? fail(502, 'Could not load music settings. Try again.')
  }
}

export async function POST(request: NextRequest) {
  const auth = await authorize(request, true, writes, 8192, valid)
  if (auth instanceof Response) return auth
  const { config, guildId, guildName, viewer } = auth
  const locale = /^en\b/i.test(request.headers.get('accept-language') ?? '') ? 'en' : 'th'
  try {
    const control = parseDashboardMusic(auth.changes)
    if (control) {
      if (!await readMusicEnabled(config, guildId)) return fail(409, 'Music is off in this server. Turn it on in Music settings first.')
      const result = await runDashboardMusic(config, guildId, viewer.id, locale, control)
      if (result.state === 'done') return json({ snapshot: result.snapshot })
      if (result.state === 'unavailable') return fail(503, 'Dashboard music controls need migration 20261205000800 applied first.')
      if (result.state === 'offline') return fail(504, 'The Music Worker did not respond. It may be offline: check that the Music Worker is running.')
      if (result.state === 'slow') return fail(504, 'The Music Worker took the request but has not finished. Refresh the queue shortly.')
      return fail(502, 'Prism could not send the music request. Try again.')
    }
    const change = parsePlaylistChange(auth.changes)
    if (!change) return fail(400, invalid)
    if (change.kind === 'delete') {
      await deletePlaylist(config, guildId, change.id)
    } else {
      const saved = await savePlaylist(config, guildId, guildName, viewer.id, change.id, change.name, change.tracks)
      if (saved === 'unavailable') return fail(503, 'Saved playlists need migration 20261205000800 applied first.')
      if (saved === 'duplicate') return fail(409, 'Another playlist already uses that name.')
      if (saved === 'limit') return fail(409, 'This server already has 20 playlists. Delete one first.')
      if (saved === 'missing') return fail(404, 'That playlist no longer exists. Refresh the page.')
    }
    await audit(config, guildId, guildName, viewer.id, 'music.playlist_' + (change.kind === 'delete' ? 'deleted' : 'saved'),
      change.kind === 'delete' ? { id: change.id } : { name: change.name, tracks: change.tracks.length }).catch(() => {})
    return json({ playlists: await listPlaylists(config, guildId) ?? [] })
  } catch {
    return fail(502, 'Could not reach the music database. Try again.')
  }
}

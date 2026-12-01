import { readdir } from 'node:fs/promises'
import { extname, join } from 'node:path'

const supported = new Set(['.mp3', '.ogg', '.opus', '.wav', '.flac', '.m4a', '.aac'])
const collator = new Intl.Collator('th', { numeric: true })

export async function listTracks(folder) {
  const entries = await readdir(folder, { withFileTypes: true }).catch(error => {
    if (error.code === 'ENOENT') return []
    throw error
  })
  return entries
    .filter(entry => entry.isFile() && supported.has(extname(entry.name).toLowerCase()))
    .map(entry => ({ name: entry.name, path: join(folder, entry.name) }))
    .sort((left, right) => collator.compare(left.name, right.name))
}

export function findTrack(tracks, title) {
  const names = tracks.filter(track => track.name.toLowerCase() === title.trim().toLowerCase())
  return names.length === 1 ? names[0] : null
}

export const displayTrack = track => track.name.replace(/[\p{Cc}\p{Cf}]/gu, '').slice(0, 70)

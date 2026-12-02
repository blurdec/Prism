import { lstat, open, realpath } from 'node:fs/promises'
import { dirname, join } from 'node:path'

const catalogLimit = 128 * 1024
export const trackByteLimit = 64 * 1024 * 1024
export const trackIdPattern = /^[a-z\d][a-z\d-]{0,39}$/

export type Track = { id: string; title: string; path: string }

function trackFields(entry: unknown) {
  if (!entry || typeof entry !== 'object' || !('id' in entry) || !('title' in entry) || !('file' in entry)
    || typeof entry.id !== 'string' || !trackIdPattern.test(entry.id)
    || typeof entry.title !== 'string' || !entry.title.trim() || entry.title.length > 100 || /[\x00-\x1f\x7f]/.test(entry.title)
    || typeof entry.file !== 'string' || !/^[\w-][\w.-]{0,115}\.ogg$/i.test(entry.file)) {
    throw new Error('Invalid catalog entry. Use an ID slug, a title, and an adjacent .ogg filename.')
  }
  return { id: entry.id, title: entry.title.trim(), file: entry.file }
}

async function checkOpus(path: string) {
  if (!(await lstat(path)).isFile()) throw new Error('Catalog audio must be a regular file.')
  const file = await open(path, 'r')
  try {
    const info = await file.stat()
    if (!info.isFile() || info.size < 47 || info.size > trackByteLimit) {
      throw new Error('Catalog audio must be a regular Ogg Opus file smaller than 64 MiB.')
    }
    const header = Buffer.alloc(304)
    const { bytesRead } = await file.read(header)
    const headOffset = 27 + (header[26] ?? 0)
    if (header.toString('ascii', 0, 4) !== 'OggS' || headOffset + 19 > bytesRead
      || header.toString('ascii', headOffset, headOffset + 8) !== 'OpusHead'
      || header[headOffset + 9] !== 2 || header.readUInt32LE(headOffset + 12) !== 48_000) {
      throw new Error('Catalog audio must be stereo Ogg Opus at 48 kHz.')
    }
  } finally {
    await file.close()
  }
}

export async function readCatalog(location: string): Promise<ReadonlyMap<string, Track>> {
  const catalogPath = await realpath(location)
  const base = dirname(catalogPath)
  if (!(await lstat(catalogPath)).isFile()) throw new Error('The catalog must be a regular JSON file.')
  const file = await open(catalogPath, 'r')
  let data: unknown
  try {
    if (!(await file.stat()).isFile()) throw new Error('The catalog must be a regular JSON file.')
    const buffer = Buffer.alloc(catalogLimit + 1)
    const { bytesRead } = await file.read(buffer)
    if (!bytesRead || bytesRead >= buffer.length) throw new Error('The catalog must be 128 KiB or smaller.')
    data = JSON.parse(buffer.toString('utf8', 0, bytesRead))
  } finally {
    await file.close()
  }
  if (!Array.isArray(data) || !data.length || data.length > 250) {
    throw new Error('Use a JSON array containing between 1 and 250 tracks.')
  }

  const catalog = new Map<string, Track>()
  for (const entry of data as unknown[]) {
    const { id, title, file } = trackFields(entry)
    if (catalog.has(id)) throw new Error('Track IDs must be unique.')
    const path = join(base, file)
    if (await realpath(path) !== path) throw new Error('Catalog tracks must be files in the catalog directory.')
    await checkOpus(path)
    catalog.set(id, { id, title, path })
  }
  return catalog
}

// Licensed TTS voice: Google Cloud Text-to-Speech, used when the owner sets GOOGLE_TTS_API_KEY. Google Translate's
// voice (tts.ts) is free but unofficial and can stop working; Cloud TTS has a documented API and a free monthly
// allowance. Cloud TTS answers with audio bytes, not a link, so the worker keeps each clip in memory for a minute and
// serves it on an internal port for Lavalink's HTTP source to fetch. If Cloud TTS fails, Prism falls back to the
// Translate voice for that line.
import { randomUUID } from 'node:crypto'
import { createServer, type Server } from 'node:http'
import type { TtsLanguage } from './tts.js'

const voiceCodes: Record<TtsLanguage, string> = {
  th: 'th-TH', en: 'en-US', ja: 'ja-JP', ko: 'ko-KR', 'zh-CN': 'cmn-CN', vi: 'vi-VN', id: 'id-ID', fr: 'fr-FR', de: 'de-DE', es: 'es-ES',
}

export type CloudTtsConfig = { key: string; port: number; baseUrl: string }

/** null when the owner has not set a key, so Prism keeps the free Translate voice. */
export function readCloudTts(env: NodeJS.ProcessEnv): CloudTtsConfig | null {
  const key = env.GOOGLE_TTS_API_KEY?.trim()
  if (!key) return null
  if (!/^[\w-]{20,100}$/.test(key)) throw new Error('GOOGLE_TTS_API_KEY must be a Google Cloud API key (letters, digits, - and _).')
  const port = Number(env.PRISM_TTS_PORT?.trim() || 8090)
  if (!Number.isInteger(port) || port < 1024 || port > 65535) throw new Error('PRISM_TTS_PORT must be a port number from 1024 to 65535.')
  // Lavalink fetches the clips from here. In the bundled compose file Lavalink reaches this service as "music".
  const raw = env.PRISM_TTS_URL?.trim() || `http://music:${port}`
  let url: URL
  try {
    url = new URL(raw)
  } catch {
    throw new Error('PRISM_TTS_URL must be the address Lavalink uses to reach this worker, such as http://music:8090.')
  }
  if (!['http:', 'https:'].includes(url.protocol) || url.username || url.password || url.search || url.hash) {
    throw new Error('PRISM_TTS_URL must be an http(s) address without a login, query or #.')
  }
  return { key, port, baseUrl: url.href.replace(/\/$/, '') }
}

/** Clips live for a minute (long enough for Lavalink to fetch one) and at most 50 are kept. */
export function createClipStore(ttlMs = 60_000, max = 50, now = Date.now) {
  const clips = new Map<string, { audio: Buffer; at: number }>()
  const sweep = () => {
    for (const [id, clip] of clips) if (now() - clip.at > ttlMs) clips.delete(id)
    while (clips.size > max) clips.delete(clips.keys().next().value!)
  }
  return {
    put(audio: Buffer) {
      const id = randomUUID()
      clips.set(id, { audio, at: now() })
      sweep()
      return id
    },
    get(id: string) {
      sweep()
      return clips.get(id)?.audio
    },
  }
}
export type ClipStore = ReturnType<typeof createClipStore>

const clipPath = /^\/tts\/([0-9a-f-]{36})\.mp3$/

export function startClipServer(store: ClipStore, port: number): Server {
  const server = createServer((req, res) => {
    const id = req.method === 'GET' || req.method === 'HEAD' ? clipPath.exec(req.url ?? '')?.[1] : undefined
    const audio = id ? store.get(id) : undefined
    if (!audio) {
      res.writeHead(404).end()
      return
    }
    res.writeHead(200, { 'Content-Type': 'audio/mpeg', 'Content-Length': audio.length, 'Cache-Control': 'no-store' })
    res.end(req.method === 'HEAD' ? undefined : audio)
  })
  server.listen(port)
  return server
}

/** One line of speech as MP3, or null when Cloud TTS refuses or fails (Prism then uses the Translate voice). */
export async function synthesize(key: string, text: string, lang: TtsLanguage, fetchImpl: typeof fetch = fetch): Promise<Buffer | null> {
  try {
    const response = await fetchImpl('https://texttospeech.googleapis.com/v1/text:synthesize', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Goog-Api-Key': key },
      body: JSON.stringify({ input: { text }, voice: { languageCode: voiceCodes[lang] }, audioConfig: { audioEncoding: 'MP3' } }),
      signal: AbortSignal.timeout(8_000),
    })
    if (!response.ok) return null
    const body = await response.json() as { audioContent?: unknown }
    if (typeof body.audioContent !== 'string' || !body.audioContent || body.audioContent.length > 2_000_000) return null
    const audio = Buffer.from(body.audioContent, 'base64')
    return audio.length ? audio : null
  } catch {
    return null
  }
}

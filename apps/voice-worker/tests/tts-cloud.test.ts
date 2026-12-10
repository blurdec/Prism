import assert from 'node:assert/strict'
import test from 'node:test'
import { createClipStore, readCloudTts, startClipServer, synthesize } from '../src/tts-cloud.js'

const key = 'AIzaSyD-test_key_1234567890abcdef'

test('Cloud TTS stays off without a key and validates the settings', () => {
  assert.equal(readCloudTts({}), null)
  assert.deepEqual(readCloudTts({ GOOGLE_TTS_API_KEY: key }), { key, port: 8090, baseUrl: 'http://music:8090' })
  assert.equal(readCloudTts({ GOOGLE_TTS_API_KEY: key, PRISM_TTS_URL: 'http://100.64.0.2:8090/' })?.baseUrl, 'http://100.64.0.2:8090')
  assert.throws(() => readCloudTts({ GOOGLE_TTS_API_KEY: 'bad key' }), /GOOGLE_TTS_API_KEY/)
  assert.throws(() => readCloudTts({ GOOGLE_TTS_API_KEY: key, PRISM_TTS_PORT: '80' }), /PRISM_TTS_PORT/)
  assert.throws(() => readCloudTts({ GOOGLE_TTS_API_KEY: key, PRISM_TTS_URL: 'http://u:p@music:8090' }), /PRISM_TTS_URL/)
})

test('clips expire after a minute and at most 50 are kept', () => {
  let now = 0
  const store = createClipStore(60_000, 2, () => now)
  const a = store.put(Buffer.from('a'))
  const b = store.put(Buffer.from('b'))
  const c = store.put(Buffer.from('c'))
  assert.equal(store.get(a), undefined)
  assert.equal(store.get(b)?.toString(), 'b')
  now = 61_000
  assert.equal(store.get(c), undefined)
})

test('the clip server serves stored clips only', async () => {
  const store = createClipStore()
  const id = store.put(Buffer.from('mp3'))
  const server = startClipServer(store, 0)
  await new Promise(resolve => server.once('listening', resolve))
  const port = (server.address() as { port: number }).port
  try {
    const ok = await fetch(`http://127.0.0.1:${port}/tts/${id}.mp3`)
    assert.equal(ok.status, 200)
    assert.equal(ok.headers.get('content-type'), 'audio/mpeg')
    assert.equal(await ok.text(), 'mp3')
    assert.equal((await fetch(`http://127.0.0.1:${port}/tts/00000000-0000-0000-0000-000000000000.mp3`)).status, 404)
    assert.equal((await fetch(`http://127.0.0.1:${port}/etc/passwd`)).status, 404)
  } finally {
    server.close()
  }
})

test('synthesize sends the key in a header and returns the audio, or null on failure', async () => {
  let sent: { url: string; init: RequestInit } | undefined
  const ok = (async (url: string, init: RequestInit) => {
    sent = { url, init }
    return Response.json({ audioContent: Buffer.from('voice').toString('base64') })
  }) as unknown as typeof fetch
  assert.equal((await synthesize(key, 'สวัสดี', 'th', ok))?.toString(), 'voice')
  assert.equal(sent?.url, 'https://texttospeech.googleapis.com/v1/text:synthesize')
  assert.equal((sent?.init.headers as Record<string, string>)['X-Goog-Api-Key'], key)
  assert.equal(JSON.parse(String(sent?.init.body)).voice.languageCode, 'th-TH')
  assert.ok(!sent?.url.includes(key))
  const refused = (async () => new Response('{}', { status: 403 })) as unknown as typeof fetch
  assert.equal(await synthesize(key, 'hi', 'en', refused), null)
  const broken = (async () => { throw new Error('offline') }) as unknown as typeof fetch
  assert.equal(await synthesize(key, 'hi', 'en', broken), null)
})

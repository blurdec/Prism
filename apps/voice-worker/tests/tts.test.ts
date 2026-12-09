import assert from 'node:assert/strict'
import { test } from 'node:test'
import { readQueuedRow } from '../src/music-queue.js'
import { speechText, ttsUrl } from '../src/tts.js'

const base = { attachments: 0, speaker: 'Mint', speakerId: '1000000000000000001', previousSpeakerId: null, lang: 'th' as const }

test('speech reads the name once per speaker and turns links, emoji and markdown into plain words', () => {
  assert.equal(speechText({ ...base, content: 'สวัสดี **ทุกคน** <:wave:1000000000000000002> https://example.com/x' }), 'Mint บอกว่า สวัสดี ทุกคน wave ลิงก์')
  assert.equal(speechText({ ...base, previousSpeakerId: base.speakerId, content: 'ต่อเลย' }), 'ต่อเลย')
  assert.equal(speechText({ ...base, lang: 'en', content: 'hello' }), 'Mint said hello')
  assert.equal(speechText({ ...base, content: '||spoiler|| ```code```' }), null)
  assert.equal(speechText({ ...base, previousSpeakerId: base.speakerId, content: '', attachments: 1 }), 'ส่งไฟล์')
  assert.equal(speechText({ ...base, previousSpeakerId: base.speakerId, content: 'ก'.repeat(500) })?.length, 200)
})

test('the TTS clip URL is Google’s voice for the chosen language, with the text encoded', () => {
  const url = new URL(ttsUrl('สวัสดี & bye', 'th'))
  assert.equal(url.origin + url.pathname, 'https://translate.google.com/translate_tts')
  assert.equal(url.searchParams.get('tl'), 'th')
  assert.equal(url.searchParams.get('q'), 'สวัสดี & bye')
})

test('queued /tts requests carry a known language and text channel, nothing else', () => {
  const row = { id: '1000000000000000003', guild_id: '1000000000000000004', user_id: '1000000000000000005', locale: 'th', position: null }
  assert.deepEqual(readQueuedRow({ ...row, command: 'tts-join', query: 'th:1000000000000000006' })?.command, { type: 'tts-join', lang: 'th', textChannelId: '1000000000000000006' })
  assert.equal(readQueuedRow({ ...row, command: 'tts-join', query: 'xx:1000000000000000006' }), null)
  assert.deepEqual(readQueuedRow({ ...row, command: 'tts-voice', query: 'ja' })?.command, { type: 'tts-voice', lang: 'ja' })
  assert.deepEqual(readQueuedRow({ ...row, command: 'tts-leave', query: null })?.command, { type: 'tts-leave' })
  assert.equal(readQueuedRow({ ...row, command: 'tts-leave', query: 'th' }), null)
})

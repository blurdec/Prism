import assert from 'node:assert/strict'
import { test } from 'node:test'
import { musicRequestId, musicRequestModal, parseMusicPanelButton, parseMusicRequestModal, parseTtsCommand, ttsCommand } from '../lib/music/commands'

const channelId = '1000000000000000005'
const messageId = '1000000000000000007'
const track = '00000000-0000-4000-8000-000000000001'

test('/tts join reads the channel it was typed in, Thai unless another voice is picked', () => {
  assert.deepEqual(parseTtsCommand({ options: [{ type: 1, name: 'join', options: [] }] }, channelId), { action: 'tts-join', query: `th:${channelId}`, position: null })
  assert.deepEqual(parseTtsCommand({ options: [{ type: 1, name: 'join', options: [{ name: 'voice', value: 'ja' }] }] }, channelId)?.query, `ja:${channelId}`)
  assert.equal(parseTtsCommand({ options: [{ type: 1, name: 'join', options: [{ name: 'voice', value: 'xx' }] }] }, channelId), null)
  assert.deepEqual(parseTtsCommand({ options: [{ type: 1, name: 'voice', options: [{ name: 'voice', value: 'en' }] }] }, channelId), { action: 'tts-voice', query: 'en', position: null })
  assert.deepEqual(parseTtsCommand({ options: [{ type: 1, name: 'leave' }] }, channelId), { action: 'tts-leave', query: null, position: null })
  assert.deepEqual(ttsCommand.options?.map(option => option.name), ['join', 'voice', 'leave'])
})

test('the room panel loop button keeps its panel scope; the request box becomes a /play', () => {
  assert.deepEqual(parseMusicPanelButton(`prism:music:loop:${track}`, channelId, messageId), { action: 'loop', query: `${track}:${channelId}:${messageId}`, position: null })
  const modal = musicRequestModal(true)
  assert.equal(modal.custom_id, musicRequestId)
  assert.equal(modal.components[0]!.components[0]!.max_length, 1000)
  assert.deepEqual(parseMusicRequestModal({ components: [{ type: 1, components: [{ type: 4, custom_id: 'query', value: '  Slapkiss   ปลายความฝัน ' }] }] }),
    { action: 'play', query: 'Slapkiss ปลายความฝัน', position: null })
  assert.equal(parseMusicRequestModal({ components: [{ type: 1, components: [{ type: 4, custom_id: 'query', value: '   ' }] }] }), null)
})

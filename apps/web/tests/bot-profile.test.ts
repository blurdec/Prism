import assert from 'node:assert/strict'
import test from 'node:test'
import { parseBotProfileChange } from '../lib/dashboard/bot-profile'

test('server bot profile accepts omitted fields and explicit resets', () => {
  assert.deepEqual(parseBotProfileChange({ nick: ' Prism FM ', bio: null }), { nick: 'Prism FM', bio: null })
  assert.deepEqual(parseBotProfileChange({ avatar: null }), { avatar: null })
  assert.equal(parseBotProfileChange({}), null)
  assert.equal(parseBotProfileChange({ nick: 'a'.repeat(33) }), null)
  assert.equal(parseBotProfileChange({ nick: 'Prism', id: '123' }), null)
})

test('server bot profile rejects remote URLs, invalid image data, and oversized files', () => {
  assert.equal(parseBotProfileChange({ avatar: 'https://example.com/avatar.png' }), null)
  assert.equal(parseBotProfileChange({ avatar: 'data:image/png;base64,YQ==' }), null)
  const oversized = Buffer.alloc(1024 * 1024 + 1)
  oversized.set([255, 216, 255])
  assert.equal(parseBotProfileChange({ avatar: 'data:image/jpeg;base64,' + oversized.toString('base64') }), null)
  const jpeg = Buffer.from([255, 216, 255, 224, 255, 217]).toString('base64')
  assert.deepEqual(parseBotProfileChange({ banner: 'data:image/jpeg;base64,' + jpeg }), { banner: 'data:image/jpeg;base64,' + jpeg })
})

import assert from 'node:assert/strict'
import test from 'node:test'
import { parseAutoReactChange } from '../lib/community/auto-reacts'

const channelId = '1400000000000000006'

test('auto reacts accepts one valid emoji or deletion and rejects unusable targets', () => {
  assert.deepEqual(parseAutoReactChange({ channelId, reaction: 'U+2705' }), {
    channelId, reaction: { key: 'unicode:2705', api: '\u2705' },
  })
  assert.deepEqual(parseAutoReactChange({ channelId, reaction: null }), { channelId, reaction: null })
  assert.equal(parseAutoReactChange({ channelId, reaction: 'U+110000' }), null)
  assert.equal(parseAutoReactChange({ channelId, reaction: 'hello' }), null)
  assert.equal(parseAutoReactChange({ channelId: '1', reaction: 'U+2705' }), null)
  assert.equal(parseAutoReactChange({ channelId, reaction: 'U+2705', roleId: channelId }), null)
})

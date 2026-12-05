import assert from 'node:assert/strict'
import { test } from 'node:test'
import { moveItem, simulateAutoresponders } from '../lib/community/automation-flow'
import type { Autoresponder } from '../lib/community/settings'

const rule = (id: string, trigger: string, extra: Partial<Autoresponder> = {}): Autoresponder =>
  ({ id, trigger, match: 'contains', response: 'Hi', roleId: null, cooldownSeconds: 0, channelIds: [], ...extra })

test('the builder test box matches like the Member Worker: first match wins, case and spaces ignored', () => {
  const rules = [rule('aaaaaaaa', 'join', { channelIds: ['1100000000000000001'] }), rule('bbbbbbbb', 'how do i join'), rule('cccccccc', 'join')]
  assert.equal(simulateAutoresponders(rules, '  How do I JOIN? ', '1100000000000000001')?.index, 0)
  const elsewhere = simulateAutoresponders(rules, 'how do i join', '1100000000000000002')
  assert.equal(elsewhere?.index, 1, 'a channel-limited rule is skipped outside its channels')
  assert.deepEqual(elsewhere?.shadowed, [2], 'later matches are reported as not running')
  assert.equal(simulateAutoresponders([rule('dddddddd', 'hello', { match: 'exact' })], 'hello there', null), null)
  assert.equal(simulateAutoresponders([rule('eeeeeeee', 'hel', { match: 'starts' })], 'Hello', null)?.index, 0)
  assert.equal(simulateAutoresponders(rules, '   ', null), null)
})

test('reordering keeps every automation', () => {
  assert.deepEqual(moveItem(['a', 'b', 'c'], 2, 0), ['c', 'a', 'b'])
  assert.deepEqual(moveItem(['a', 'b'], 0, -1), ['a', 'b'])
})

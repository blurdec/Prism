import assert from 'node:assert/strict'
import { test } from 'node:test'
import { moveItem, simulateAutoresponders } from '../lib/community/automation-flow'
import { parseCommunityChange, ruleApplies, type Autoresponder } from '../lib/community/settings'

const rule = (id: string, trigger: string, extra: Partial<Autoresponder> = {}): Autoresponder =>
  ({ id, trigger, match: 'contains', response: 'Hi', roleId: null, cooldownSeconds: 0, channelIds: [], enabled: true, ignoredChannelIds: [], requiredRoleIds: [], ignoredRoleIds: [], replyStyle: 'text', embedTitle: '', embedColor: '#a78bfa', ...extra })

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

test('ends-with, switched-off rules, ignored channels and role conditions', () => {
  const channel = '1100000000000000001'
  assert.equal(simulateAutoresponders([rule('aaaaaaaa', 'thanks', { match: 'ends' })], 'ok THANKS ', null)?.index, 0)
  assert.equal(simulateAutoresponders([rule('aaaaaaaa', 'thanks', { match: 'ends' })], 'thanks ok', null), null)
  assert.equal(simulateAutoresponders([rule('aaaaaaaa', 'hi', { enabled: false }), rule('bbbbbbbb', 'hi')], 'hi', null)?.index, 1)
  assert.equal(simulateAutoresponders([rule('aaaaaaaa', 'hi', { ignoredChannelIds: [channel] })], 'hi', channel), null)
  const gated = rule('aaaaaaaa', 'hi', { requiredRoleIds: ['1100000000000000010'], ignoredRoleIds: ['1100000000000000011'] })
  assert.equal(ruleApplies(gated, channel, null, []), false, 'needs one of the roles')
  assert.equal(ruleApplies(gated, channel, null, ['1100000000000000010']), true)
  assert.equal(ruleApplies(gated, channel, null, ['1100000000000000010', '1100000000000000011']), false, 'ignored roles win')
  assert.equal(ruleApplies(rule('aaaaaaaa', 'hi', { channelIds: [channel] }), '1100000000000000099', channel, []), true, 'a thread counts as its parent')
})

test('rules saved before the new fields still load, switched on with no conditions', () => {
  const old = { id: 'abcd1234', trigger: 'hi', match: 'exact', response: 'hello', roleId: null, cooldownSeconds: 0, channelIds: [] }
  const parsed = parseCommunityChange({ module: 'autoresponders', settings: [old] })
  assert.ok(parsed && parsed.module === 'autoresponders')
  assert.deepEqual(parsed.settings[0], { ...old, enabled: true, ignoredChannelIds: [], requiredRoleIds: [], ignoredRoleIds: [], replyStyle: 'text', embedTitle: '', embedColor: '#a78bfa' })
  assert.equal(parseCommunityChange({ module: 'autoresponders', settings: [{ ...old, enabled: 'yes', ignoredChannelIds: [], requiredRoleIds: [], ignoredRoleIds: [] }] }), null)
  assert.equal(parseCommunityChange({ module: 'autoresponders', settings: [{ ...old, match: 'regex' }] }), null)
})

test('embed reply style: rules saved with conditions but no style still load as plain text; the style fields go together', () => {
  const conditions = { id: 'abcd1234', trigger: 'hi', match: 'ends', response: 'hello', roleId: null, cooldownSeconds: 0, channelIds: [],
    enabled: false, ignoredChannelIds: [], requiredRoleIds: [], ignoredRoleIds: [] }
  const parsed = parseCommunityChange({ module: 'autoresponders', settings: [conditions] })
  assert.ok(parsed && parsed.module === 'autoresponders')
  assert.deepEqual(parsed.settings[0], { ...conditions, replyStyle: 'text', embedTitle: '', embedColor: '#a78bfa' })
  const embed = { ...conditions, replyStyle: 'embed', embedTitle: '  How to join ', embedColor: '#FF0080' }
  const saved = parseCommunityChange({ module: 'autoresponders', settings: [embed] })
  assert.ok(saved && saved.module === 'autoresponders')
  assert.deepEqual(saved.settings[0], { ...embed, embedTitle: 'How to join', embedColor: '#ff0080' })
  const bad = (extra: Record<string, unknown>) => parseCommunityChange({ module: 'autoresponders', settings: [{ ...embed, ...extra }] })
  assert.equal(bad({ replyStyle: 'card' }), null)
  assert.equal(bad({ embedColor: 'red' }), null)
  assert.equal(bad({ embedColor: '#fff' }), null)
  assert.equal(bad({ embedTitle: 'x'.repeat(257) }), null)
  assert.equal(bad({ extra: 1 }), null)
  const without = (key: keyof typeof embed) => Object.fromEntries(Object.entries(embed).filter(([name]) => name !== key))
  assert.equal(parseCommunityChange({ module: 'autoresponders', settings: [without('embedColor')] }), null, 'half a group is rejected')
  assert.equal(parseCommunityChange({ module: 'autoresponders', settings: [without('enabled')] }), null)
  assert.ok(parseCommunityChange({ module: 'autoresponders', settings: [{ ...embed, embedTitle: '   ' }] }), 'a blank title is allowed')
})

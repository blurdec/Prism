import assert from 'node:assert/strict'
import test from 'node:test'
import { FollowUps, LogGate, MessageGate, RateWindows, clipText, eventKey, matchTrigger, readMessageRules, readOutcome, roleChanges } from '../src/member-relay.js'

const guildId = '123456789012345678'

test('rate windows cap each guild separately and reopen after the window', () => {
  const windows = new RateWindows(2, 1_000)
  assert.equal(windows.allow('a', 0), true)
  assert.equal(windows.allow('a', 1), true)
  assert.equal(windows.allow('a', 2), false)
  assert.equal(windows.allow('b', 2), true)
  assert.equal(windows.allow('a', 1_001), true)
})

test('the log gate probes unknown guilds, then follows the relay answer until it expires', () => {
  const gate = new LogGate(1_000)
  assert.equal(gate.shouldForward(guildId, 0), true)
  gate.remember(guildId, false, 0)
  assert.equal(gate.shouldForward(guildId, 500), false)
  assert.equal(gate.shouldForward(guildId, 1_001), true)
  gate.remember(guildId, true, 1_001)
  assert.equal(gate.shouldForward(guildId, 1_500), true)
})

test('follow-ups replace a timer for the same key, reject invalid delays, and respect capacity', async t => {
  t.mock.timers.enable({ apis: ['setTimeout'] })
  const runs: string[] = []
  const followUps = new FollowUps(1, 10_000)
  assert.equal(followUps.schedule('g:u', 100, () => runs.push('first')), true)
  assert.equal(followUps.schedule('g:u', 200, () => runs.push('second')), true)
  assert.equal(followUps.schedule('g:other', 100, () => runs.push('other')), false)
  assert.equal(followUps.schedule('g:u', -1, () => runs.push('invalid')), false)
  assert.equal(followUps.schedule('g:u', 20_000, () => runs.push('too-late')), false)
  t.mock.timers.tick(250)
  assert.deepEqual(runs, ['second'])
  assert.equal(followUps.size, 0)
})

test('relay outcomes are validated before scheduling anything', () => {
  assert.deepEqual(readOutcome({ logEvents: true }), { logEvents: true })
  assert.deepEqual(readOutcome({ logEvents: false, followUp: { kind: 'autorole', userId: guildId, delaySeconds: 600 } }),
    { logEvents: false, followUp: { kind: 'autorole', userId: guildId, delaySeconds: 600 } })
  assert.deepEqual(readOutcome({ logEvents: true, followUp: { kind: 'autorole', userId: 'x', delaySeconds: 600 } }), { logEvents: true })
  assert.deepEqual(readOutcome({ logEvents: true, followUp: { kind: 'autorole', userId: guildId, delaySeconds: 99_999 } }), { logEvents: true })
  assert.equal(readOutcome(null), null)
  assert.equal(readOutcome({}), null)
})

test('role changes ignore @everyone and report additions and removals', () => {
  assert.deepEqual(roleChanges([guildId, '2', '3'], [guildId, '3', '4'], guildId), { added: ['4'], removed: ['2'], roles: ['3', '4'] })
  assert.deepEqual(roleChanges([], [], guildId), { added: [], removed: [], roles: [] })
})

test('forwarded text is clipped and event keys stay within the relay format', () => {
  assert.equal(clipText(null), null)
  assert.equal(clipText('a'.repeat(1_500))?.length, 1_000)
  assert.match(eventKey('Edit', '123', 'A b'), /^[a-z0-9:-]{1,96}$/)
  assert.ok(eventKey('x'.repeat(200)).length <= 96)
})

test('message rules are read strictly and dropped when malformed', () => {
  const messages = { xpCooldownSeconds: 60, triggers: [{ id: 'abcd1234', trigger: 'hello', match: 'contains', cooldownSeconds: 10, channelIds: [] }] }
  assert.deepEqual(readOutcome({ logEvents: false, messages })?.messages, messages)
  assert.equal(readOutcome({ logEvents: false, messages: { xpCooldownSeconds: 5, triggers: [] } })?.messages, undefined)
  assert.equal(readOutcome({ logEvents: false, messages: { xpCooldownSeconds: null, triggers: [{ id: 'bad', trigger: 'x', match: 'contains', cooldownSeconds: 0, channelIds: [] }] } })?.messages, undefined)
  assert.deepEqual(readOutcome({ logEvents: true, messages: { xpCooldownSeconds: null, triggers: [] } }), { logEvents: true, messages: { xpCooldownSeconds: null, triggers: [] } })
})

test('triggers match case-insensitively and respect channel limits', () => {
  const rules = [
    { id: 'aaaaaaaa', trigger: 'Rules', match: 'exact' as const, cooldownSeconds: 0, channelIds: [] },
    { id: 'bbbbbbbb', trigger: '!faq', match: 'starts' as const, cooldownSeconds: 0, channelIds: ['10000000000000001'] },
    { id: 'cccccccc', trigger: 'discord.gg', match: 'contains' as const, cooldownSeconds: 0, channelIds: [] },
  ]
  assert.equal(matchTrigger(rules, '  rules ', '1', null)?.id, 'aaaaaaaa')
  assert.equal(matchTrigger(rules, 'the rules', '1', null), undefined)
  assert.equal(matchTrigger(rules, '!faq please', '10000000000000002', null), undefined)
  assert.equal(matchTrigger(rules, '!faq please', '10000000000000002', '10000000000000001')?.id, 'bbbbbbbb')
  assert.equal(matchTrigger(rules, 'join DISCORD.GG/x', '1', null)?.id, 'cccccccc')
  assert.equal(matchTrigger(rules, '', '1', null), undefined)
})

test('message gate probes once, expires rules and enforces cooldowns', () => {
  const gate = new MessageGate(1_000)
  assert.equal(gate.rules('g', 0), null)
  gate.remember('g', { xpCooldownSeconds: null, triggers: [] }, 0, 100)
  assert.deepEqual(gate.rules('g', 50), { xpCooldownSeconds: null, triggers: [] })
  assert.equal(gate.rules('g', 150), null)
  gate.remember('g', { xpCooldownSeconds: 60, triggers: [] }, 200)
  assert.equal(gate.rules('g', 1_199)?.xpCooldownSeconds, 60)
  assert.equal(gate.ready('xp:g:u', 60, 0), true)
  assert.equal(gate.ready('xp:g:u', 60, 59_999), false)
  assert.equal(gate.ready('xp:g:u', 60, 60_000), true)
})


test('reads sticky channel cooldowns alongside existing message rules', () => {
  const channelId = '1400000000000000001'
  assert.deepEqual(readMessageRules({
    xpCooldownSeconds: 30, triggers: [], sticky: [{ channelId, cooldownSeconds: 60 }, { channelId, cooldownSeconds: 0 }],
  }), { xpCooldownSeconds: 30, triggers: [], sticky: [{ channelId, cooldownSeconds: 60 }] })
})

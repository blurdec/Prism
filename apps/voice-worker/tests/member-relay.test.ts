import assert from 'node:assert/strict'
import test from 'node:test'
import { FollowUps, LogGate, RateWindows, clipText, eventKey, readOutcome, roleChanges } from '../src/member-relay.js'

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

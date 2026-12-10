import assert from 'node:assert/strict'
import test from 'node:test'
import { expandShortCommand, toShortCommands } from '../lib/discord/short-commands'
import { musicCommand, parseMusicCommand } from '../lib/music/commands'
import { moderationCommands } from '../lib/safety/mod-commands'
import { commandInput } from '../lib/community/tools'

test('music and shards subcommands are registered as short top-level commands', () => {
  const names = toShortCommands([musicCommand]).map(command => command.name)
  assert.deepEqual(names, ['play', 'queue', 'skip', 'pause', 'resume', 'stop', 'shuffle', 'clear', 'remove', 'volume', 'join', 'leave'])
  const play = toShortCommands([musicCommand]).find(command => command.name === 'play')
  assert.equal(play?.options?.[0]?.name, 'query')
  assert.deepEqual(toShortCommands(moderationCommands).map(command => command.name), ['timeout', 'kick', 'ban', 'warn', 'warns', 'purge', 'untimeout', 'unban', 'case'])
  assert.equal(toShortCommands([{ name: 'chamber', description: 'x' }])[0]?.name, 'voice')
  assert.equal(toShortCommands([{ name: 'rank', description: 'x' }])[0]?.name, 'rank')
})

test('short interactions are rewritten to the internal command before handling', () => {
  const play = expandShortCommand({ type: 2, data: { name: 'play', type: 1, options: [{ type: 3, name: 'query', value: 'lofi' }] } }) as { data: unknown }
  assert.deepEqual(parseMusicCommand(play.data), { action: 'play', query: 'lofi', position: null })
  const daily = expandShortCommand({ type: 2, data: { name: 'daily', type: 1 } }) as { data: { name: string } }
  assert.equal(daily.data.name, 'shards')
  assert.equal(commandInput(daily.data).sub, 'daily')
  assert.equal((expandShortCommand({ type: 2, data: { name: 'status', type: 1 } }) as { data: { name: string } }).data.name, 'prism-status')
  assert.equal((expandShortCommand({ type: 2, data: { name: 'warns', type: 1 } }) as { data: { name: string } }).data.name, 'warnings')
  const custom = { type: 2, data: { name: 'rules', type: 1 } }
  assert.equal(expandShortCommand(custom), custom)
  const button = { type: 3, data: { custom_id: 'play' } }
  assert.equal(expandShortCommand(button), button)
  assert.equal((expandShortCommand({ type: 2, data: { name: 'toString', type: 1 } }) as { data: { name: string } }).data.name, 'toString')
})

test('/purge keeps pinned, old and filtered-out messages', async () => {
  const { purgeTargets, parsePurgeCommand } = await import('../lib/safety/mod-commands')
  const now = Date.parse('2026-12-05T00:00:00Z')
  const at = (days: number) => new Date(now - days * 86_400_000).toISOString()
  const messages = [
    { id: '100000000000000001', timestamp: at(1), author: { id: '200000000000000001' } },
    { id: '100000000000000002', timestamp: at(1), author: { id: '200000000000000002', bot: true } },
    { id: '100000000000000003', timestamp: at(1), author: { id: '200000000000000001' }, pinned: true },
    { id: '100000000000000004', timestamp: at(20), author: { id: '200000000000000001' } },
  ]
  assert.deepEqual(purgeTargets(messages, parsePurgeCommand({ amount: 10 })!, now), { ids: ['100000000000000001', '100000000000000002'], tooOld: 1 })
  assert.deepEqual(purgeTargets(messages, parsePurgeCommand({ amount: 10, bots: true })!, now).ids, ['100000000000000002'])
  assert.deepEqual(purgeTargets(messages, parsePurgeCommand({ amount: 10, member: '200000000000000001' })!, now).ids, ['100000000000000001'])
  assert.deepEqual(purgeTargets(messages, parsePurgeCommand({ amount: 1 })!, now).ids, ['100000000000000001'])
  assert.equal(parsePurgeCommand({ amount: 101 }), null)
})

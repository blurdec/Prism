import assert from 'node:assert/strict'
import test from 'node:test'
import { expandShortCommand, toShortCommands } from '../lib/discord/short-commands'
import { musicCommand, parseMusicCommand } from '../lib/music/commands'
import { moderationCommands } from '../lib/safety/mod-commands'
import { commandInput } from '../lib/community/tools'

test('music and shards subcommands are registered as short top-level commands', () => {
  const names = toShortCommands([musicCommand]).map(command => command.name)
  assert.deepEqual(names, ['play', 'queue', 'skip', 'pause', 'resume', 'stop', 'shuffle', 'clear', 'remove'])
  const play = toShortCommands([musicCommand]).find(command => command.name === 'play')
  assert.equal(play?.options?.[0]?.name, 'query')
  assert.deepEqual(toShortCommands(moderationCommands).map(command => command.name), ['timeout', 'kick', 'ban', 'warn', 'warns'])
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

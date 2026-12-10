import assert from 'node:assert/strict'
import test from 'node:test'
import { parseGiveawayCommand } from '../lib/community/activity-slash'
import { globalCommands, globalCommandsMatch } from '../lib/discord/global-commands'

test('Giveaway slash takes only positive database IDs in the bigint range', () => {
  const data = (sub: string, id: unknown) => ({ options: [{ type: 1, name: sub, options: [{ name: 'id', value: id }] }] })
  assert.deepEqual(parseGiveawayCommand(data('end', '42')), { mode: 'end', giveawayId: '42' })
  assert.deepEqual(parseGiveawayCommand(data('reroll', '9223372036854775807')), { mode: 'reroll', giveawayId: '9223372036854775807' })
  assert.equal(parseGiveawayCommand(data('reroll', '9223372036854775808')), null)
  assert.equal(parseGiveawayCommand(data('cancel', '42')), null)
  assert.equal(parseGiveawayCommand(data('end', 42)), null)
})

test('Discord global registration detects changes to subcommands as well as command names', () => {
  const giveaway = globalCommands.find(command => command.name === 'giveaway')
  assert.ok(giveaway?.options?.length)
  assert.equal(globalCommands.find(command => command.name === 'invite')?.options?.[0]?.name, 'leaderboard')
  assert.equal(globalCommandsMatch(globalCommands.map(command => command.name === 'giveaway' ? { ...command, options: [] } : command)), false)
})

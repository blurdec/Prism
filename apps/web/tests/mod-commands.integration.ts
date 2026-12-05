import assert from 'node:assert/strict'
import { test } from 'node:test'
import { desiredGuildCommands } from '../lib/community/commands'
import { defaultCommunity } from '../lib/community/settings'

test('moderation commands are registered only while the module is on', () => {
  const names = (enabled: boolean) => desiredGuildCommands({ ...defaultCommunity(), modCommands: { enabled } }).map(command => command.name)
  assert.deepEqual(names(false), [])
  assert.deepEqual(names(true), ['timeout', 'kick', 'ban'])
})

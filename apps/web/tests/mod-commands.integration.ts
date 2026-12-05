import assert from 'node:assert/strict'
import { test } from 'node:test'
import { desiredGuildCommands } from '../lib/community/commands'
import { defaultCommunity } from '../lib/community/settings'

test('moderation commands are registered only while the module is on', () => {
  const names = (enabled: boolean) => desiredGuildCommands({ ...defaultCommunity(), modCommands: { enabled } }).map(command => command.name)
  assert.deepEqual(names(false), [])
  assert.deepEqual(names(true), ['timeout', 'kick', 'ban', 'warn', 'warns'])
})

test('/rank and /levels are registered together while Light is on', () => {
  const names = desiredGuildCommands({ ...defaultCommunity(), levels: { ...defaultCommunity().levels, enabled: true } }).map(command => command.name)
  assert.deepEqual(names, ['rank', 'levels'])
})

test('/cards is registered next to /daily and /balance while Shards is on', () => {
  const names = desiredGuildCommands({ ...defaultCommunity(), shards: { ...defaultCommunity().shards, enabled: true } }).map(command => command.name)
  assert.ok(names.includes('daily') && names.includes('balance'))
  assert.ok(names.includes('cards'))
  assert.equal(desiredGuildCommands(defaultCommunity()).some(command => command.name === 'cards'), false)
})

import assert from 'node:assert/strict'
import { test } from 'node:test'
import { desiredGuildCommands } from '../lib/community/commands'
import { defaultCommunity } from '../lib/community/settings'

test('moderation commands are registered only while the module is on', () => {
  const names = (enabled: boolean) => desiredGuildCommands({ ...defaultCommunity(), modCommands: { enabled } }).map(command => command.name)
  assert.deepEqual(names(false), [])
  assert.deepEqual(names(true), ['timeout', 'kick', 'ban', 'warn', 'warns', 'purge'])
})

test('/rank and /levels are registered together while Light is on, with /spectrum and /goal', () => {
  const names = desiredGuildCommands({ ...defaultCommunity(), levels: { ...defaultCommunity().levels, enabled: true } }).map(command => command.name)
  assert.deepEqual(names, ['rank', 'levels', 'spectrum', 'stats', 'goal'])
})

test('/cards is registered next to /daily and /balance while Shards is on', () => {
  const names = desiredGuildCommands({ ...defaultCommunity(), shards: { ...defaultCommunity().shards, enabled: true } }).map(command => command.name)
  assert.ok(names.includes('daily') && names.includes('balance'))
  assert.ok(names.includes('cards'))
  assert.equal(desiredGuildCommands(defaultCommunity()).some(command => command.name === 'cards'), false)
})

test('/ticket open|claim|close is registered only while tickets are on', () => {
  const tickets = (enabled: boolean) => desiredGuildCommands({ ...defaultCommunity(), tickets: { ...defaultCommunity().tickets, enabled } })
  assert.equal(tickets(false).some(command => command.name === 'ticket'), false)
  const ticket = tickets(true).find(command => command.name === 'ticket')
  assert.deepEqual(ticket?.options?.map(option => option.name), ['open', 'claim', 'close'])
})

import assert from 'node:assert/strict'
import test from 'node:test'
import { counterChannelName, discordCounterValue, parseDiscordCounter } from '../lib/community/discord-counters'

const guildId = '1053288239975608317'
const channelId = '1053288239975608318'

test('accepts only a known counter metric, Discord channel and slug prefix', () => {
  const valid = { metric: 'members', channelId, prefix: 'member-count', enabled: true }
  assert.deepEqual(parseDiscordCounter(valid), valid)
  assert.equal(parseDiscordCounter({ ...valid, channelId: '1' }), null)
  assert.equal(parseDiscordCounter({ ...valid, prefix: 'man- ' }), null)
  assert.equal(parseDiscordCounter({ ...valid, prefix: '<@everyone>' }), null)
  assert.equal(parseDiscordCounter({ ...valid, metric: 'unverified' }), null)
  assert.equal(counterChannelName('member-count', 12345), 'member-count-12345')
})

test('counts Discord resources accurately and keeps an unavailable count distinct from zero', () => {
  assert.equal(discordCounterValue('members', guildId, { id: guildId, approximate_member_count: 24 }), 24)
  assert.equal(discordCounterValue('members', guildId, { id: channelId, approximate_member_count: 99 }), null)
  assert.equal(discordCounterValue('members', guildId, { id: guildId }), null)
  assert.equal(discordCounterValue('members', guildId, { id: guildId, approximate_member_count: 0 }), 0)
  assert.equal(discordCounterValue('roles', guildId, [{ id: guildId }, { id: channelId }]), 1)
  assert.equal(discordCounterValue('channels', guildId, [{ id: guildId, type: 4 }, { id: channelId, type: 0 }]), 1)
  assert.equal(discordCounterValue('channels', guildId, [{ id: channelId, type: 0, guild_id: channelId }]), null)
})

import assert from 'node:assert/strict'
import test from 'node:test'
import { slots, toolCommands } from '../lib/community/tools'
import { toolReply } from '../lib/community/tool-replies'
import { defaultCommunity } from '../lib/community/settings'
import { toShortCommands } from '../lib/discord/short-commands'

test('slots pays three of a kind, refunds two of a kind and loses otherwise', () => {
  assert.deepEqual(slots(50, [4, 4, 4]).amount, 450)
  assert.deepEqual(slots(50, [0, 0, 0]).amount, 150)
  assert.equal(slots(50, [0, 0, 1]).amount, 0)
  assert.equal(slots(50, [0, 1, 2]).amount, -50)
  assert.match(slots(50, [0, 1, 2]).detail, /^\[ 🍒 🍋 🔔 \]$/)
})

test('the new economy commands are registered as short commands while Shards is on', () => {
  const shards = { ...defaultCommunity().shards, enabled: true }
  const names = toShortCommands(toolCommands({ ...defaultCommunity(), shards })).map(command => command.name)
  for (const name of ['balance', 'daily', 'work', 'coinflip', 'dice', 'slots', 'pay', 'leaderboard', 'history']) assert.ok(names.includes(name), name)
  const noGames = toShortCommands(toolCommands({ ...defaultCommunity(), shards: { ...shards, games: false } })).map(command => command.name)
  assert.ok(!noGames.includes('slots') && noGames.includes('pay'))
})

test('economy replies have Thai versions', () => {
  assert.equal(toolReply('th', 'You gave **50 Shards** to <@123456789012345678>. Balance: 10 Shards.'), 'โอน **50 Shards** ให้ <@123456789012345678> แล้ว ยอดคงเหลือ: 10 Shards')
  assert.equal(toolReply('th', '[ 🍒 🍋 🔔 ] You lost 50 Shards. Balance: 0 Shards.'), '[ 🍒 🍋 🔔 ] คุณเสีย 50 Shards ยอดคงเหลือ: 0 Shards')
  assert.match(toolReply('th', '**Shards leaderboard**\n1. <@1> · 5 Shards'), /^\*\*อันดับ Shards\*\*\n1\. <@1>/)
})

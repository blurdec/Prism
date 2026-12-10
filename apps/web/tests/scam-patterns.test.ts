import assert from 'node:assert/strict'
import { test } from 'node:test'
import { looksLikeScam, scamKeywords, scamRegexPatterns } from '../lib/safety/scam-patterns'

test('scam patterns fit Discord’s limits', () => {
  assert.ok(scamRegexPatterns.length <= 10)
  for (const pattern of scamRegexPatterns) assert.ok(pattern.length <= 260 && !/\(\?[=!<]/.test(pattern), 'no look-around: Discord runs Rust regex')
  assert.ok(scamKeywords.every(keyword => keyword.length <= 60))
})

test('fake gift links are caught and real Discord and Steam links are not', () => {
  for (const scam of ['FREE NITRO for 3 months https://discord-gift.com/abc', 'claim your nitro now', '@everyone nitro gift for you https://x.ru',
    'https://dlscord.com/gifts/123', 'steamcommunlty.com/tradeoffer/new', 'go to discordnitro.ru', 'free steam gift card here https://steam-gift.store'])
    assert.ok(looksLikeScam(scam), scam)
  for (const fine of ['https://discord.gift/AbCdEf', 'join discord.gg/prism', 'cdn.discordapp.com/attachments/1/2/a.png', 'https://steamcommunity.com/id/me',
    'store.steampowered.com/app/730', 'I bought nitro yesterday', 'is nitro worth it?', 'ซื้อ nitro ที่ไหนดี'])
    assert.ok(!looksLikeScam(fine), fine)
})

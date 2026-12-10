import assert from 'node:assert/strict'
import test from 'node:test'
import { avatarUrl, levelUpPayload, spectrumBar, xpForLevel } from '../lib/community/levels'
import { defaultCommunity, defaultLevelCard, readCommunity } from '../lib/community/settings'

const userId = '223456789012345678', guildId = '123456789012345678', role = '323456789012345678'
const event = { userId, name: 'Nina', level: 5, xp: xpForLevel(5), server: 'Prism *Lounge*', avatar: 'https://cdn.discordapp.com/embed/avatars/1.png', rewardRoleIds: [role] }

test('the spectrum bar fills red to violet towards the next level', () => {
  assert.equal(spectrumBar(xpForLevel(5), 5), '⬛'.repeat(10))
  const half = xpForLevel(5) + (xpForLevel(6) - xpForLevel(5)) / 2
  assert.equal(spectrumBar(half, 5), '🟥🟥🟧🟧🟨' + '⬛'.repeat(5))
  assert.equal(spectrumBar(xpForLevel(6) - 1, 5), '🟥🟥🟧🟧🟨🟩🟩🟦🟦' + '⬛')
})

test('the level-up card has the avatar, text, bar, reward and a safe footer', () => {
  const payload = levelUpPayload(defaultLevelCard(), event)
  assert.ok('components' in payload)
  assert.equal(payload.flags, 32768)
  assert.deepEqual(payload.allowed_mentions, { users: [userId], roles: [] }, 'the reward role is shown but not pinged')
  const json = JSON.stringify(payload)
  assert.match(json, new RegExp(`<@${userId}> ขึ้นเป็น \\*\\*เลเวล 5\\*\\*`))
  assert.match(json, /"type":11,"media":\{"url":"https:\/\/cdn.discordapp.com\/embed\/avatars\/1.png"\}/)
  assert.match(json, new RegExp(`ได้รับยศ <@&${role}>`))
  assert.match(json, /Light · Prism Lounge/)
  assert.doesNotMatch(JSON.stringify(levelUpPayload({ ...defaultLevelCard(), showAvatar: false, showProgress: false }, event)), /"type":11|⬛/)
  assert.deepEqual(levelUpPayload({ ...defaultLevelCard(), style: 'text', message: '{name} → {level}' }, event), { content: 'Nina → 5', allowed_mentions: { users: [userId], roles: [] } })
})

test('level cards validate and old settings load the default', () => {
  const levels = { ...defaultCommunity().levels, card: { ...defaultLevelCard(), color: '#FF0080', image: 'https://cdn.example.com/up.gif' } }
  assert.deepEqual(readCommunity({ levels }).levels.card, { ...levels.card, color: '#ff0080' })
  assert.deepEqual(readCommunity({ levels: { ...levels, card: { ...levels.card, image: 'http://x.test/a.gif' } } }).levels.card, defaultLevelCard())
})

test('avatar links come from the member, the user, or the default set', () => {
  const hash = 'a'.repeat(32)
  assert.equal(avatarUrl(guildId, { avatar: hash, user: { id: userId, avatar: null } }), `https://cdn.discordapp.com/guilds/${guildId}/users/${userId}/avatars/${hash}.png?size=128`)
  assert.equal(avatarUrl(guildId, { user: { id: userId, avatar: hash } }), `https://cdn.discordapp.com/avatars/${userId}/${hash}.png?size=128`)
  assert.match(avatarUrl(guildId, { user: { id: userId, avatar: 'bad' } }) ?? '', /embed\/avatars\/[0-5]\.png$/)
  assert.equal(avatarUrl(guildId, null), null)
})

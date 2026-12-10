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

test('cards saved before themes load with the Prism theme', async () => {
  const first: Partial<ReturnType<typeof defaultLevelCard>> = { ...defaultLevelCard() }
  delete first.theme
  delete first.background
  const stored = { ...defaultCommunity().levels, card: { ...first, color: '#123456' } }
  assert.deepEqual(readCommunity({ levels: stored }).levels.card, { ...defaultLevelCard(), color: '#123456' })
  assert.equal(readCommunity({ levels: { ...stored, card: { ...defaultLevelCard(), theme: 'unknown' } } }).levels.card.theme, 'prism', 'an unknown theme is rejected')
  assert.equal(readCommunity({ levels: { ...stored, card: { ...defaultLevelCard(), style: 'image', theme: 'sakura' } } }).levels.card.theme, 'sakura')
})

test('the picture style shows the signed picture and keeps the text short', async () => {
  const { levelImageUrl, readLevelImage } = await import('../lib/community/level-image')
  const secret = 'a'.repeat(48)
  const url = levelImageUrl('https://prism.test', secret, { name: 'Nina', server: 'Prism Lounge', level: 5, xp: xpForLevel(5), avatar: event.avatar, theme: 'sakura', color: '#F9A8D4', background: 'https://img.example.com/bg.png' })
  assert.ok(url)
  const params = new URL(url).searchParams
  assert.deepEqual(readLevelImage(params, secret), { name: 'Nina', server: 'Prism Lounge', level: 5, xp: xpForLevel(5), avatar: 'https://cdn.discordapp.com/embed/avatars/1.png?size=256', theme: 'sakura', color: '#f9a8d4', background: 'https://img.example.com/bg.png' })
  assert.equal(readLevelImage(params, 'b'.repeat(48)), null, 'another secret does not verify')
  params.set('d', params.get('d')!.slice(0, -2) + 'AA')
  assert.equal(readLevelImage(params, secret), null, 'altered data does not verify')

  const json = JSON.stringify(levelUpPayload({ ...defaultLevelCard(), style: 'image' }, event, url))
  assert.ok(json.includes(url))
  assert.doesNotMatch(json, /⬛|"type":11/, 'no emoji bar or avatar beside the picture')
  assert.match(JSON.stringify(levelUpPayload({ ...defaultLevelCard(), style: 'image' }, event, null)), /"type":11/, 'without a picture link the card is used')
})

test('backgrounds are fetched only from public https hosts, as PNG or JPEG', async () => {
  const { backgroundData, publicImageUrl } = await import('../lib/community/level-image')
  for (const bad of ['http://img.example.com/a.png', 'https://127.0.0.1/a.png', 'https://[::1]/a.png', 'https://localhost/a.png', 'https://printer.local/a.png', 'https://u:p@img.example.com/a.png', 'https://img.example.com:8443/a.png', 'https://metadata/a.png'])
    assert.equal(publicImageUrl(bad), false, bad)
  assert.equal(publicImageUrl('https://i.imgur.com/abc.png'), true)
  const png = (type: string, size = 3) => (async () => new Response(new Uint8Array(size), { headers: { 'content-type': type } })) as unknown as typeof fetch
  assert.equal(await backgroundData('https://i.imgur.com/a.png', png('image/png')), 'data:image/png;base64,AAAA')
  assert.equal(await backgroundData('https://i.imgur.com/a.gif', png('image/gif')), null)
  assert.equal(await backgroundData('https://i.imgur.com/a.png', png('image/png', 4_000_001)), null)
  assert.equal(await backgroundData('https://i.imgur.com/a.png', (async () => { throw new Error('redirect') }) as unknown as typeof fetch), null)
})

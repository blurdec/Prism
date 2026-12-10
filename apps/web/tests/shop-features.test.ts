import assert from 'node:assert/strict'
import { test } from 'node:test'
import { orderPayload, panelPayload, parseTicketCustomId, pickedProduct } from '../lib/community/tickets'
import { buttonEmoji, defaultCommunity, readCommunity } from '../lib/community/settings'
import { defaultGreeting, greetingPayload, parseGreeting } from '../lib/greetings/template'
import { parseVoiceRouletteButton, parseVoiceRoulettePanel, voiceRoulettePayload, defaultVoiceRoulettePanel } from '../lib/discord/voice-roulette'

const channelId = '1980000000000000001'

test('a decorated ticket panel has the colour, a picture beside the text, a banner and a button emoji', () => {
  const panel = panelPayload({ title: 'open ticket for buying', message: 'สั่งซื้อ สอบถาม กดปุ่มล่าง', buttonLabel: 'สั่งซื้อ · สอบถาม',
    panelColor: '#c4b5fd', panelImage: 'https://cdn.example.com/banner.png', panelThumbnail: 'https://cdn.example.com/sticker.png', buttonEmoji: '🎫' })
  const container = panel.components[0]!
  assert.equal(container.accent_color, 0xc4b5fd)
  assert.equal((container.components[0] as { type: number; accessory: { media: { url: string } } }).accessory.media.url, 'https://cdn.example.com/sticker.png')
  assert.equal((container.components[1] as { type: number }).type, 12)
  assert.deepEqual((container.components[2] as { components: { emoji: unknown }[] }).components[0]!.emoji, { name: '🎫' })
  // Panels saved before decoration look the same as before.
  const plain = panelPayload({ title: 'Help', message: 'Press', buttonLabel: 'Open' }).components[0]!
  assert.equal(plain.accent_color, 0x67e8f9)
  assert.equal(plain.components.length, 2)
})

test('ticket decoration is validated and older saved settings still load', () => {
  assert.deepEqual(buttonEmoji('<a:ticket:123456789012345678>'), { name: 'ticket', id: '123456789012345678', animated: true })
  assert.equal(buttonEmoji('hello'), undefined)
  assert.equal(buttonEmoji(''), null)
  const { panelColor: _c, panelImage: _i, panelThumbnail: _t, buttonEmoji: _e, ...previous } = defaultCommunity().tickets
  void _c; void _i; void _t; void _e
  assert.equal(readCommunity({ tickets: previous }).tickets.panelColor, '#67e8f9')
  assert.equal(readCommunity({ tickets: { ...defaultCommunity().tickets, panelImage: 'http://insecure.example/x.png' } }).tickets.panelImage, '')
})

test('the boost thank-you mentions the booster and reports the boost count', () => {
  const rule = parseGreeting({ ...defaultGreeting('boost'), enabled: true, channelId, ping: true, card: true, includeBots: true })!
  assert.equal(rule.ping, true)
  assert.equal(rule.card, false)
  assert.equal(rule.includeBots, false)
  const payload = greetingPayload(rule, { userId: '1980000000000000002', username: 'March', server: 'Shop', count: 23, avatar: '' }, 'n'.repeat(24))
  assert.equal(payload.content, '<@1980000000000000002>')
  assert.ok('embeds' in payload)
  assert.match(payload.embeds[0]!.description, /23 boosts/)
  assert.deepEqual(payload.allowed_mentions.users, ['1980000000000000002'])
})

test('the random voice panel has four buttons and only known modes reach the worker', () => {
  const payload = voiceRoulettePayload(defaultVoiceRoulettePanel)
  assert.equal(payload.components.flatMap(row => row.components).length, 4)
  assert.deepEqual(parseVoiceRouletteButton('prism:vroom:busy'), { action: 'voice-random', query: 'busy', position: null })
  assert.equal(parseVoiceRouletteButton('prism:vroom:everyone'), null)
  assert.equal(parseVoiceRoulettePanel({ ...defaultVoiceRoulettePanel, image: 'javascript:alert(1)' }), null)
})

test('a custom command can reply with a picture, such as a payment QR code', () => {
  const command = { name: 'howtopay', description: 'How to pay', response: 'สแกนจ่ายได้เลย', private: false, roleId: null }
  const saved = readCommunity({ customCommands: [{ ...command, image: 'https://cdn.example.com/qr.png', color: '#F9A8D4' }] }).customCommands[0]
  assert.equal(saved?.image, 'https://cdn.example.com/qr.png')
  assert.equal(saved?.color, '#f9a8d4')
  assert.equal(readCommunity({ customCommands: [{ ...command, image: 'https://cdn.example.com/qr.png' }] }).customCommands.length, 0)
  assert.equal(readCommunity({ customCommands: [command] }).customCommands[0]?.image, undefined)
})

test('voice joins, leaves and moves are logged when the voice group is on, and older log settings still load', async () => {
  const { parseSafetyEvent, shouldLog, logMessagePayload } = await import('../lib/safety/events')
  const { defaultSafety, readSafety } = await import('../lib/safety/settings')
  const event = parseSafetyEvent({ kind: 'voice-log', id: 'vlog:1', userId: '1980000000000000002', joinedId: '1980000000000000003', leftId: null })!
  assert.equal(event.kind, 'voice-log')
  const logs = { ...defaultSafety().serverLogs, channelId, events: { ...defaultSafety().serverLogs.events, voice: true } }
  assert.equal(shouldLog(logs, event), true)
  assert.equal(shouldLog({ ...logs, events: { ...logs.events, voice: false } }, event), false)
  assert.match(logMessagePayload(event, 'n').embeds[0]!.title, /Joined voice channel/)
  const old = { channelId, events: { messages: true, members: false, roles: false, channels: false }, ignoredChannelIds: [], ignoredRoleIds: [], retentionDays: 30 }
  assert.equal(readSafety({ serverLogs: old }).serverLogs.events.voice, false)
})

test('the join nickname template fills the name, keeps 32 characters and needs {name}', async () => {
  const { joinNickname, readSafety, defaultSafety } = await import('../lib/safety/settings')
  assert.equal(joinNickname('୨୧ ˚₊ {name}', 'Arinus'), '୨୧ ˚₊ Arinus')
  assert.equal(joinNickname('{name}', 'x'.repeat(40)).length, 32)
  const roles = defaultSafety().joinRoles
  assert.equal(readSafety({ joinRoles: { ...roles, nickname: '୨୧ {name}' } }).joinRoles.nickname, '୨୧ {name}')
  assert.equal(readSafety({ joinRoles: { ...roles, nickname: 'no placeholder' } }).joinRoles.nickname, '')
  const { nickname: _n, ...previous } = roles
  void _n
  assert.equal(readSafety({ joinRoles: previous }).joinRoles.nickname, '')
})

test('a welcome can name who invited the member and their invite count', () => {
  const rule = parseGreeting({ ...defaultGreeting('welcome'), enabled: true, channelId, format: 'text', body: 'ใครเข้ามา {member} · เชิญจาก {inviter} · {invites}' })!
  const member = { userId: '1980000000000000002', username: 'Lilurz', server: 'Shop', count: 10, avatar: '' }
  assert.match(greetingPayload(rule, { ...member, inviterId: '1980000000000000009', invites: 144 }, 'n'.repeat(24)).content ?? '', /<@1980000000000000009> · 144/)
  assert.match(greetingPayload(rule, member, 'n'.repeat(24)).content ?? '', /ไม่ทราบ · -/)
})

test('ticket products: saved with the panel, shown as a menu and picked by position', () => {
  const defaults = defaultCommunity().tickets
  const products = [{ name: 'Nitro 1 เดือน', price: '150฿', description: 'ส่งภายใน 10 นาที' }, { name: 'Boost', price: '', description: '' }]
  const saved = readCommunity({ ...defaultCommunity(), tickets: { ...defaults, products } })
  assert.deepEqual(saved.tickets.products, products)
  const { products: _drop, ...older } = defaults
  void _drop
  assert.deepEqual(readCommunity({ ...defaultCommunity(), tickets: older }).tickets.products, [], 'settings saved before products load with none')
  for (const bad of [[{ name: '', price: '', description: '' }], [products[0], { ...products[0] }], Array.from({ length: 26 }, (_, i) => ({ name: 'p' + i, price: '', description: '' }))]) {
    assert.deepEqual(readCommunity({ ...defaultCommunity(), tickets: { ...defaults, products: bad } }).tickets, defaults)
  }
  const panel = JSON.stringify(panelPayload({ ...defaults, products }))
  assert.match(panel, /"custom_id":"prism:ticket:order"/)
  assert.match(panel, /"description":"150฿ · ส่งภายใน 10 นาที"/)
  assert.doesNotMatch(JSON.stringify(panelPayload(defaults)), /prism:ticket:order/)
  assert.deepEqual(parseTicketCustomId('prism:ticket:order'), { action: 'order' })
  assert.equal(pickedProduct(products, ['1']), products[1])
  assert.equal(pickedProduct(products, ['2']), null)
  assert.equal(pickedProduct(products, ['x']), null)
  assert.match(JSON.stringify(orderPayload('1980000000000000002', products[0]!)), /Nitro 1 เดือน.*ราคา: 150฿/)
})

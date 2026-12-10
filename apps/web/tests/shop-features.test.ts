import assert from 'node:assert/strict'
import { test } from 'node:test'
import { panelPayload } from '../lib/community/tickets'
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

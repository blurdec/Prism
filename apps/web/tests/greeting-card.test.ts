import assert from 'node:assert/strict'
import { test } from 'node:test'
import { cardUrl, normalizeCard, readCard } from '../lib/greetings/card'
import { defaultGreeting, greetingPayload, parseGreeting } from '../lib/greetings/template'

const secret = 'c3'.repeat(32)
const origin = 'https://prism.example'
const data = { kind: 'welcome' as const, username: 'Nina', server: 'Prism Lounge', count: 128, color: '#8B5CF6',
  avatar: 'https://cdn.discordapp.com/avatars/1100000000000000003/0123456789abcdef0123456789abcdef.webp?size=64' }

function params(url: string) {
  return new URL(url).searchParams
}

test('signs card data and reads it back normalized', () => {
  const url = cardUrl(origin, secret, data)
  assert.ok(url?.startsWith(origin + '/api/cards/greeting?d='))
  const card = readCard(params(url!), secret)
  assert.deepEqual(card, { ...data, color: '#8b5cf6', avatar: data.avatar.replace('.webp?size=64', '.png?size=256') })
})

test('rejects altered payloads, signatures and other secrets', () => {
  const url = new URL(cardUrl(origin, secret, data)!)
  const other = new URL(cardUrl(origin, secret, { ...data, username: 'Mallory' })!)
  const swapped = new URLSearchParams({ d: other.searchParams.get('d')!, s: url.searchParams.get('s')! })
  assert.equal(readCard(swapped, secret), null)
  assert.equal(readCard(url.searchParams, 'd4'.repeat(32)), null)
  assert.equal(readCard(new URLSearchParams({ d: url.searchParams.get('d')! }), secret), null)
  assert.equal(readCard(new URLSearchParams({ d: url.searchParams.get('d')!, s: 'x'.repeat(10) }), secret), null)
})

test('only renders Discord CDN avatars and strips control characters', () => {
  for (const avatar of ['https://example.com/a.png', 'http://cdn.discordapp.com/embed/avatars/1.png', 'https://cdn.discordapp.com.evil/embed/avatars/1.png', ''])
    assert.equal(normalizeCard({ ...data, avatar })?.avatar, 'https://cdn.discordapp.com/embed/avatars/0.png')
  assert.equal(normalizeCard({ ...data, avatar: 'https://cdn.discordapp.com/avatars/1100000000000000003/a_0123456789abcdef0123456789abcdef.gif' })?.avatar,
    'https://cdn.discordapp.com/avatars/1100000000000000003/a_0123456789abcdef0123456789abcdef.png?size=256')
  assert.equal(normalizeCard({ ...data, username: '‮Ni\u0000na' })?.username, 'Nina')
  assert.equal([...normalizeCard({ ...data, username: 'น'.repeat(50) })!.username].length, 32)
  assert.equal(normalizeCard({ ...data, username: '  ' }), null)
  assert.equal(normalizeCard({ ...data, count: -1 }), null)
  assert.equal(normalizeCard({ ...data, color: 'red' }), null)
})

test('uses the card as the embed image only for public embed rules', () => {
  const member = { username: 'Nina', server: 'Prism', count: 3, userId: '1100000000000000003', avatar: 'https://cdn.discordapp.com/embed/avatars/1.png' }
  const rule = { ...defaultGreeting('welcome'), format: 'embed' as const, banner: 'https://example.com/banner.png', card: true }
  const withCard = greetingPayload(rule, member, 'n', 'https://prism.example/card')
  assert.ok('embeds' in withCard)
  assert.equal(withCard.embeds[0]?.image?.url, 'https://prism.example/card')
  assert.equal(withCard.embeds[0]?.thumbnail, undefined)
  const withoutCard = greetingPayload({ ...rule, card: false }, member, 'n', 'https://prism.example/card')
  assert.ok('embeds' in withoutCard)
  assert.equal(withoutCard.embeds[0]?.image?.url, 'https://example.com/banner.png')
  assert.equal(parseGreeting({ ...defaultGreeting('welcome-dm'), card: true })?.card, false)
  const legacy: Record<string, unknown> = { ...defaultGreeting('goodbye') }
  delete legacy.card
  assert.equal(parseGreeting(legacy)?.card, false)
  assert.equal(parseGreeting({ ...defaultGreeting('goodbye'), card: 'yes' }), null)
})

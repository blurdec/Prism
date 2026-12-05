import assert from 'node:assert/strict'
import { test } from 'node:test'
import { defaultGreeting, greetingPayload, parseGreeting } from '../lib/greetings/template'

const member = {
  userId: '1100000000000000001', username: 'Nina', server: 'Prism Test', count: 42,
  avatar: 'https://cdn.discordapp.com/embed/avatars/2.png',
}
const channelId = '1100000000000000002'

test('requires a channel for enabled public greetings and normalizes DM options', () => {
  assert.equal(parseGreeting({ ...defaultGreeting('welcome'), enabled: true }), null)
  const dm = parseGreeting({ ...defaultGreeting('welcome-dm'), enabled: true, channelId, ping: true, includeBots: true })
  assert.ok(dm)
  assert.equal(dm.channelId, '')
  assert.equal(dm.ping, false)
  assert.equal(dm.includeBots, false)
  assert.equal(parseGreeting({ ...defaultGreeting('welcome'), banner: 'javascript:alert(1)' }), null)
})

test('resolves message variables and prevents arbitrary pings in plaintext', () => {
  const rule = { ...defaultGreeting('welcome'), format: 'text' as const, body: 'Welcome {member} to {server} #{count} @everyone' }
  const noPing = greetingPayload(rule, member, 'sample')
  assert.equal(noPing.content, 'Welcome Nina to Prism Test #42 @everyone')
  assert.deepEqual(noPing.allowed_mentions, { parse: [], users: [] })
  const ping = greetingPayload({ ...rule, ping: true }, member, 'sample')
  assert.equal(ping.content, 'Welcome <@1100000000000000001> to Prism Test #42 @everyone')
  assert.deepEqual(ping.allowed_mentions.users, [member.userId])
  assert.equal(ping.enforce_nonce, true)
})

test('renders embed details and pings only on opt-in welcome messages', () => {
  const rule = { ...defaultGreeting('welcome'), body: 'Hello {member}', footer: '{count} members', ping: true, banner: 'https://example.com/banner.png' }
  const message = greetingPayload(rule, member, 'sample')
  assert.ok('embeds' in message)
  assert.equal(message.embeds[0]?.description, 'Hello Nina')
  assert.equal(message.embeds[0]?.footer?.text, '42 members')
  assert.equal(message.embeds[0]?.thumbnail?.url, member.avatar)
  assert.equal(message.content, '<@1100000000000000001>')
  const goodbye = greetingPayload({ ...rule, kind: 'goodbye' }, member, 'sample')
  assert.equal(goodbye.content, undefined)
  assert.deepEqual(goodbye.allowed_mentions.users, [])
})

test('delivery outcomes tell closed DMs, missing permissions and deleted channels apart', async () => {
  const { deliveryOutcome } = await import('../lib/greetings/template')
  assert.equal(deliveryOutcome(200), 'sent')
  assert.equal(deliveryOutcome(403, 50007), 'dm-closed')
  assert.equal(deliveryOutcome(403, 50013), 'missing-access')
  assert.equal(deliveryOutcome(403, 50001), 'missing-access')
  assert.equal(deliveryOutcome(404, 10003), 'channel-missing')
  assert.equal(deliveryOutcome(429), 'rate-limited')
  assert.equal(deliveryOutcome(500), 'failed')
})

test('stored delivery results are validated before the dashboard shows them', async () => {
  const { parseDelivery } = await import('../lib/greetings/template')
  assert.deepEqual(parseDelivery({ at: '2026-12-05T10:00:00.000Z', outcome: 'sent' }), { at: '2026-12-05T10:00:00.000Z', outcome: 'sent' })
  assert.equal(parseDelivery({ at: 'yesterday', outcome: 'sent' }), null)
  assert.equal(parseDelivery({ at: '2026-12-05T10:00:00.000Z', outcome: 'exploded' }), null)
  assert.equal(parseDelivery(null), null)
})

test('copying a saved embed fills the greeting and cuts text to the greeting limits', async () => {
  const { defaultGreeting, greetingFromEmbed, parseGreeting } = await import('../lib/greetings/template')
  const base = { ...defaultGreeting('welcome'), format: 'text' as const }
  const short = greetingFromEmbed(base, { content: '', title: 'Hi {member}', description: 'Read the rules', color: '#38bdf8' })
  assert.equal(short.clipped, false)
  assert.equal(short.rule.format, 'embed')
  assert.equal(short.rule.title, 'Hi {member}')
  assert.equal(short.rule.body, 'Read the rules')
  assert.equal(short.rule.color, '#38bdf8')
  const long = greetingFromEmbed(base, { content: '', title: 't'.repeat(200), description: 'd'.repeat(3000), color: 'nope' })
  assert.equal(long.clipped, true)
  assert.equal(long.rule.title.length, 120)
  assert.equal(long.rule.body.length, 1000)
  assert.equal(long.rule.color, base.color)
  assert.ok(parseGreeting(long.rule), 'the copied greeting still passes validation')
  const contentOnly = greetingFromEmbed(base, { content: 'Plain text', title: '', description: '', color: '#ffffff' })
  assert.equal(contentOnly.rule.body, 'Plain text')
})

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

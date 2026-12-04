import assert from 'node:assert/strict'
import { test } from 'node:test'
import { honeypotAlert, parseHoneypotSettings, privateHoneypotChannel } from '../lib/community/honeypot'

const guildId = '1400000000000000011'
const watch = '1400000000000000012'
const alerts = '1400000000000000013'
const messageId = '1400000000000000014'

test('honeypot settings reject identical channels and require a watch and private destination when enabled', () => {
  assert.deepEqual(parseHoneypotSettings({ enabled: true, watchChannelId: watch, alertChannelId: alerts }),
    { enabled: true, watchChannelId: watch, alertChannelId: alerts })
  assert.equal(parseHoneypotSettings({ enabled: true, watchChannelId: watch, alertChannelId: watch }), null)
  assert.equal(parseHoneypotSettings({ enabled: true, watchChannelId: null, alertChannelId: alerts }), null)
  assert.equal(parseHoneypotSettings({ enabled: true, watchChannelId: watch, alertChannelId: alerts, action: 'ban' }), null)
  assert.deepEqual(parseHoneypotSettings({ enabled: false, watchChannelId: null, alertChannelId: null }),
    { enabled: false, watchChannelId: null, alertChannelId: null })
})

test('honeypot alert ignores content and identity, suppresses mentions and uses a replay nonce', () => {
  const payload = honeypotAlert(guildId, watch, messageId, 'test-nonce')
  assert.equal(payload.content, 'A message was posted in the watched channel. Review the event in Discord: https://discord.com/channels/1400000000000000011/1400000000000000012/1400000000000000014')
  assert.deepEqual(payload.allowed_mentions, { parse: [] })
  assert.equal(payload.enforce_nonce, true)
  assert.equal(payload.nonce, 'test-nonce')
})

test('honeypot destinations must deny View Channel to the base member role', () => {
  const roles = [{ id: guildId, permissions: '1024' }]
  assert.equal(privateHoneypotChannel(guildId, roles, []), false)
  assert.equal(privateHoneypotChannel(guildId, roles, [{ id: guildId, type: 0, deny: '1024', allow: '0' }]), true)
  assert.equal(privateHoneypotChannel(guildId, [], [{ id: guildId, type: 0, deny: '1024', allow: '0' }]), false)
})

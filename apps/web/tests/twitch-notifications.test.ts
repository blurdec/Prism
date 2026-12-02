import assert from 'node:assert/strict'
import { createHmac } from 'node:crypto'
import test from 'node:test'
import { notificationRequestBytes } from '../lib/notifications/request-body'
import { verifyTwitchSignature } from '../lib/notifications/signature'
import { parseNotificationRuleInput, renderNotificationTemplate, type NotificationVariables } from '../lib/notifications/template'

const template = { content: 'Watch {streamer} at {url}', title: '{title}', description: '{game}', color: '#818cf8' }
const rule = { guildId: '1100000000000000001', channelId: '1100000000000000002', twitchLogin: 'Creator', enabled: true, template }
const variables: NotificationVariables = { streamer: 'Creator', twitchLogin: 'creator', url: 'https://www.twitch.tv/creator', title: 'Live', game: 'Music' }

test('validates exact notification fields and Discord length limits', () => {
  assert.equal(parseNotificationRuleInput(rule)?.twitchLogin, 'creator')
  assert.equal(parseNotificationRuleInput({ ...rule, url: 'https://example.com' }), null)
  assert.equal(parseNotificationRuleInput({ ...rule, template: { ...template, fields: [] } }), null)
  assert.equal(parseNotificationRuleInput({ ...rule, channelId: '0' }), null)
  assert.equal(parseNotificationRuleInput({ ...rule, twitchLogin: 'twitch.tv/creator' }), null)
  assert.equal(parseNotificationRuleInput({ ...rule, template: { ...template, description: 'a'.repeat(4097) } }), null)
  assert.equal(parseNotificationRuleInput({ ...rule, template: { ...template, color: '#ffaa00ff' } }), null)
  assert.equal(parseNotificationRuleInput({ ...rule, template: { ...template, title: '\0' } }), null)
  assert.equal(parseNotificationRuleInput({ ...rule, template: { ...template, title: '\uD800' } }), null)
  assert.equal(parseNotificationRuleInput({ ...rule, template: { ...template, content: '', title: ' ', description: '' } }), null)
})

test('replaces only known tokens and safely counts Discord UTF-16 limits', () => {
  assert.deepEqual(renderNotificationTemplate(template, variables), {
    content: 'Watch Creator at https://www.twitch.tv/creator', title: 'Live', description: 'Music', color: '#818cf8',
  })
  const long = renderNotificationTemplate({ ...template, title: 'a{title}', content: '{unknown}' }, { ...variables, title: '😀'.repeat(200) })
  assert.equal(long.title.length, 255)
  assert.equal(long.title.isWellFormed(), true)
  assert.equal(long.content, '{unknown}')
})

test('verifies the exact Twitch message id, timestamp, and raw body', () => {
  const now = Date.parse('2026-12-02T06:07:08Z')
  const eventId = 'event-a'
  const time = '2026-12-02T06:07:00.500100400Z'
  const secret = 'fixture-for-unit-tests'
  const body = Buffer.from('{ "challenge": "ภาษาไทย" }')
  const signature = createHmac('sha256', secret).update(eventId).update(time).update(body).digest('hex')
  const headers = new Headers({
    'Twitch-Eventsub-Message-Id': eventId,
    'Twitch-Eventsub-Message-Timestamp': time,
    'Twitch-Eventsub-Message-Signature': `sha256=${signature}`,
  })
  assert.equal(verifyTwitchSignature(headers, body, secret, now), eventId)
  assert.equal(verifyTwitchSignature(headers, Buffer.from('{"challenge":"ภาษาไทย"}'), secret, now), null)
  assert.equal(verifyTwitchSignature(headers, body, 'not-the-fixture-secret', now), null)
  assert.equal(verifyTwitchSignature(headers, body, secret, now + 600_000), null)
  assert.equal(verifyTwitchSignature(headers, body, secret, now - 70_000), null)
})

test('bounds webhook byte streams even without declared content-length', async () => {
  const request = new Request('https://test.invalid/', { method: 'POST', body: '12345' })
  await assert.rejects(notificationRequestBytes(request, 4), { status: 413 })
})

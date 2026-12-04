import assert from 'node:assert/strict'
import test from 'node:test'
import { POST } from '../app/api/webhooks/voice-xp/route'

const origin = 'https://example.test'
const relay = 'abcd'.repeat(8)
const guildId = '1100000000000000002'
Object.assign(process.env, {
  DISCORD_APPLICATION_ID: '1100000000000000001',
  DISCORD_REDIRECT_URI: origin + '/api/auth/callback',
  DISCORD_BOT_TOKEN: 'fixture-bot',
  DISCORD_CLIENT_SECRET: 'fixture-secret',
  DASHBOARD_SESSION_SECRET: 'a1'.repeat(32),
  SUPABASE_DATABASE_URL: 'postgresql://fixture:test@localhost:5432/fixture',
  PRISM_MEMBER_EVENTS_TOKEN: relay,
})

const request = (token?: string, changes: unknown = null) => new Request(origin + '/api/webhooks/voice-xp', {
  method: 'POST', headers: token ? { Authorization: 'Bearer ' + token } : {},
  body: JSON.stringify({ guildId, changes }),
})

test('voice relay verifies authentication and payload bounds before opening the database', async () => {
  assert.equal((await POST(request())).status, 401)
  assert.equal((await POST(request('a'.repeat(63)))).status, 401)
  assert.equal((await POST(request(relay))).status, 400)
  assert.equal((await POST(request(relay, { minute: 1, attendees: [{ userId: '1', roles: [], channelId: '2', parentId: null }] }))).status, 400)
  assert.equal((await POST(request(relay, 'x'.repeat(161 * 1024)))).status, 413)
})

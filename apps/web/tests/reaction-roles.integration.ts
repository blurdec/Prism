import assert from 'node:assert/strict'
import test from 'node:test'
import { NextRequest } from 'next/server.js'
import { GET, POST } from '../app/api/dashboard/reaction-roles/route'
import { POST as relay } from '../app/api/webhooks/reaction-role-events/route'

const origin = 'https://prism-bot-community.vercel.app'
const guildId = '1400000000000000001'
const token = 'test-reaction-role-worker-token-000001'

test('reaction role routes reject unauthenticated users, other origins and invalid worker events', async t => {
  t.mock.method(globalThis, 'fetch', () => { throw new Error('Unexpected outbound request') })
  const env = {
    DISCORD_APPLICATION_ID: '1400000000000000005', DISCORD_CLIENT_SECRET: 'fixture', DISCORD_BOT_TOKEN: 'fixture',
    DISCORD_REDIRECT_URI: origin + '/api/auth/callback', DASHBOARD_SESSION_SECRET: 'de'.repeat(32),
    SUPABASE_DATABASE_URL: 'postgresql://postgres:fixture@127.0.0.1:5432/postgres', PRISM_MEMBER_EVENTS_TOKEN: token,
  }
  for (const [key, value] of Object.entries(env)) {
    const previous = process.env[key]
    process.env[key] = value
    t.after(() => { if (previous === undefined) delete process.env[key]; else process.env[key] = previous })
  }

  const url = origin + '/api/dashboard/reaction-roles?guildId=' + guildId
  assert.equal((await GET(new NextRequest(url))).status, 401)
  assert.equal((await POST(new NextRequest(url, { method: 'POST', headers: { Origin: 'https://other.invalid' } }))).status, 403)
  const relayURL = origin + '/api/webhooks/reaction-role-events'
  assert.equal((await relay(new Request(relayURL, { method: 'POST' }))).status, 401)
  assert.equal((await relay(new Request(relayURL, {
    method: 'POST', headers: { Authorization: 'Bearer ' + token },
    body: JSON.stringify({ guildId, changes: { action: 'remove', channelId: 'malformed' } }),
  }))).status, 400)
})

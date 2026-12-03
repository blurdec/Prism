import assert from 'node:assert/strict'
import { test } from 'node:test'
import { NextRequest } from 'next/server.js'
import { GET as readDashboard, PATCH } from '../app/api/dashboard/greetings/route'
import { POST as receiveEvent } from '../app/api/webhooks/member-events/route'
import { discordOAuthConfig } from '../lib/dashboard/config'
import { cookieName, nowSeconds, seal } from '../lib/dashboard/session'
import { defaultGreeting } from '../lib/greetings/template'

const origin = 'https://prism-bot-community.vercel.app'
const guildId = '1100000000000000002'
const relayToken = 'test-relay-token'.repeat(3)
Object.assign(process.env, {
  DISCORD_APPLICATION_ID: '1100000000000000001',
  DISCORD_REDIRECT_URI: origin + '/api/auth/callback',
  DISCORD_BOT_TOKEN: 'fixture-bot',
  DISCORD_CLIENT_SECRET: 'fixture-secret',
  DASHBOARD_SESSION_SECRET: 'a1'.repeat(32),
  SUPABASE_DATABASE_URL: 'postgresql://fixture:test@localhost:5432/fixture',
  PRISM_MEMBER_EVENTS_TOKEN: relayToken,
})
const auth = discordOAuthConfig()!

test('protects greeting rules from signed-out, cross-origin, and invalid dashboard requests', async () => {
  assert.equal((await readDashboard(new NextRequest(origin + '/api/dashboard/greetings?guildId=' + guildId))).status, 401)
  const cookie = cookieName(auth, 'session') + '=' + seal(auth, 'session', { accessToken: 'fixture', expiresAt: nowSeconds() + 600 })
  function save(requestOrigin: string) {
    return PATCH(new NextRequest(origin + '/api/dashboard/greetings', {
      method: 'PATCH', headers: { Origin: requestOrigin, Cookie: cookie, 'Content-Type': 'application/json' },
      body: JSON.stringify({ guildId, changes: { ...defaultGreeting('welcome'), enabled: true } }),
    }))
  }
  assert.equal((await save('https://example.invalid')).status, 403)
  assert.equal((await save(origin)).status, 400)
})

test('the member relay rejects unauthorized and invalid events before contacting Discord', async t => {
  const fetchMock = t.mock.method(globalThis, 'fetch', async () => { throw new Error('Unexpected Discord request') })
  function relay(secret?: string) {
    return receiveEvent(new Request(origin + '/api/webhooks/member-events', {
      method: 'POST',
      headers: secret ? { Authorization: 'Bearer ' + secret } : {},
      body: JSON.stringify({ guildId, changes: { kind: 'join' } }),
    }))
  }
  assert.equal((await relay()).status, 401)
  assert.equal((await relay('incorrect')).status, 401)
  assert.equal((await relay(relayToken)).status, 400)
  assert.equal(fetchMock.mock.callCount(), 0)
})

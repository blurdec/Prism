import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { test } from 'node:test'
import { NextRequest } from 'next/server.js'
import { GET as beginLogin } from '../app/api/auth/discord/route'
import { GET as completeLogin } from '../app/api/auth/callback/route'
import { GET as completeInvite } from '../app/api/auth/callback/discord/route'
import { POST as logout } from '../app/api/auth/logout/route'
import { PATCH as settings } from '../app/api/dashboard/settings/route'
import { dashboardConfig, discordOAuthConfig } from '../lib/dashboard/config'
import { readDiscordIdentity } from '../lib/dashboard/discord'
import { cookieName, nowSeconds, readAttempt, readSession, seal } from '../lib/dashboard/session'
import { createInviteAttempt, inviteStateCookie } from '../lib/discord/invite'

const origin = 'https://prism-bot-community.vercel.app'
const guildId = '1100000000000000002'
const state = 'x'.repeat(43)
const verifier = 'z'.repeat(43)
Object.assign(process.env, {
  DISCORD_APPLICATION_ID: '1100000000000000001',
  DISCORD_REDIRECT_URI: origin + '/api/auth/callback',
  DISCORD_CLIENT_SECRET: 'test-fixture',
  DASHBOARD_SESSION_SECRET: 'a1'.repeat(32),
  SUPABASE_DATABASE_URL: 'postgresql://fixture:test@localhost:5432/fixture',
})
const config = dashboardConfig()
assert.ok(config)

test('OAuth uses S256 and returns to the English dashboard when redirecting after denial', async () => {
  const start = beginLogin(new NextRequest(origin + '/api/auth/discord?locale=en'))
  assert.equal(start.status, 303)
  const redirect = new URL(start.headers.get('location')!)
  assert.equal(redirect.origin, 'https://discord.com')
  assert.equal(redirect.searchParams.get('code_challenge_method'), 'S256')
  const attemptCookie = start.cookies.get(cookieName(config, 'oauth'))
  assert.ok(attemptCookie?.httpOnly && attemptCookie.secure && attemptCookie.sameSite === 'lax')
  assert.equal(readAttempt(config, attemptCookie.value)?.locale, 'en')
  const response = await completeLogin(new NextRequest(origin + '/api/auth/callback?error=access_denied', {
    headers: { Cookie: `${attemptCookie.name}=${attemptCookie.value}` },
  }))
  assert.equal(response.headers.get('location'), origin + '/dashboard?auth=failed')
  assert.equal(response.headers.get('cache-control'), 'no-store')
  assert.equal(response.cookies.get(attemptCookie.name)?.maxAge, 0)
  assert.equal(response.cookies.has(cookieName(config, 'session')), false)
})

test('session verification rejects expired, malformed, or cross-origin and cross-purpose cookies', () => {
  const token = 'test-session-token'
  const active = seal(config, 'session', { accessToken: token, expiresAt: nowSeconds() + 600 })
  assert.equal(readSession(config, active)?.accessToken, token)
  assert.equal(readSession(config, seal(config, 'session', { accessToken: token, expiresAt: nowSeconds() - 1 })), null)
  assert.equal(readSession(config, seal(config, 'session', { accessToken: '', expiresAt: nowSeconds() + 600 })), null)
  assert.equal(readSession({ ...config, origin: 'https://example.test' }, active), null)
  assert.equal(readSession(config, seal(config, 'oauth', { state, verifier, locale: 'en', expiresAt: nowSeconds() + 600 })), null)
  const named = (viewer: unknown) => readSession(config, seal(config, 'session', { accessToken: token, expiresAt: nowSeconds() + 600, viewer } as never))?.viewer
  assert.deepEqual(named({ name: 'mira', avatarUrl: 'https://cdn.discordapp.com/avatars/1/a.webp' }), { name: 'mira', avatarUrl: 'https://cdn.discordapp.com/avatars/1/a.webp' })
  assert.deepEqual(named({ name: 'mira', avatarUrl: 'https://evil.test/a.png' }), { name: 'mira', avatarUrl: null })
  assert.equal(named({ name: '' }), undefined)
})

test('OAuth exchanges the authorization code with the matching verifier and sets a protected session', async t => {
  const databaseUrl = process.env.SUPABASE_DATABASE_URL
  delete process.env.SUPABASE_DATABASE_URL
  t.after(() => { if (databaseUrl !== undefined) process.env.SUPABASE_DATABASE_URL = databaseUrl })
  assert.equal(dashboardConfig(), null)
  const auth = discordOAuthConfig()
  assert.ok(auth)

  const start = beginLogin(new NextRequest(origin + '/api/auth/discord?locale=en'))
  const attemptCookie = start.cookies.get(cookieName(auth, 'oauth'))!
  const attempt = readAttempt(auth, attemptCookie.value)!
  const authorize = new URL(start.headers.get('location')!)
  assert.equal(authorize.origin, 'https://discord.com')
  assert.equal(authorize.searchParams.get('scope'), 'identify guilds')
  assert.equal(authorize.searchParams.get('code_challenge'), createHash('sha256').update(attempt.verifier).digest('base64url'))
  const fetchStub = t.mock.method(globalThis, 'fetch', async (url: URL | string, request?: RequestInit) => {
    if (String(url) === 'https://discord.com/api/v10/users/@me') {
      assert.deepEqual(request?.headers, { Authorization: 'Bearer test-discord-access' })
      return Response.json({ id: '1100000000000000003', username: 'fixture' })
    }
    if (String(url) === 'https://discord.com/api/v10/users/@me/guilds?limit=200') {
      return Response.json([
        { id: guildId, name: 'Manageable server', permissions: '32' },
        { id: '1100000000000000004', name: 'Member-only server', permissions: '0' },
      ])
    }
    assert.equal(String(url), 'https://discord.com/api/v10/oauth2/token')
    assert.equal(request?.method, 'POST')
    assert.equal(request?.redirect, 'error')
    assert.ok(request?.body instanceof URLSearchParams)
    assert.equal(request.body.get('code_verifier'), attempt.verifier)
    assert.equal(request.body.get('redirect_uri'), auth.redirectUri)
    return Response.json({ access_token: 'test-discord-access', token_type: 'Bearer', scope: 'identify guilds', expires_in: 100_000 })
  })
  const parameters = new URLSearchParams({ state: attempt.state, code: 'test-code' })
  const response = await completeLogin(new NextRequest(origin + '/api/auth/callback?' + parameters, {
    headers: { Cookie: `${attemptCookie.name}=${attemptCookie.value}` },
  }))
  // Token exchange, then the identity read (user + guilds) whose name and avatar the nav shows.
  assert.equal(fetchStub.mock.callCount(), 3)
  assert.equal(response.headers.get('location'), origin + '/dashboard')
  const session = response.cookies.get(cookieName(auth, 'session'))
  assert.ok(session?.httpOnly && session.secure && session.sameSite === 'lax')
  assert.equal(session.maxAge, 100000, 'as long as the Discord token, up to 7 days')
  const signedIn = readSession(auth, session.value)
  assert.deepEqual(signedIn?.viewer, { name: 'fixture', avatarUrl: null })
  assert.ok(signedIn)
  const { viewer, guilds } = await readDiscordIdentity(signedIn.accessToken)
  assert.equal(viewer.name, 'fixture')
  assert.deepEqual(guilds.map(entry => entry.id), [guildId])
  assert.equal(fetchStub.mock.callCount(), 3)

  const unconfiguredSettings = await settings(new NextRequest(origin + '/api/dashboard/settings', {
    method: 'PATCH',
    headers: { Origin: origin, Cookie: `${session.name}=${session.value}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ guildId, changes: { musicEnabled: true } }),
  }))
  assert.equal(unconfiguredSettings.status, 503)
  assert.equal((await unconfiguredSettings.json()).code, 'unavailable')
})

test('unconfigured Discord OAuth returns an explicit localized failure', t => {
  const secret = process.env.DISCORD_CLIENT_SECRET
  delete process.env.DISCORD_CLIENT_SECRET
  t.after(() => { if (secret !== undefined) process.env.DISCORD_CLIENT_SECRET = secret })
  const response = beginLogin(new NextRequest(origin + '/api/auth/discord?locale=en'))
  assert.equal(response.status, 303)
  assert.equal(response.headers.get('location'), origin + '/dashboard?auth=unavailable')
  assert.equal(response.headers.get('cache-control'), 'no-store')
  assert.equal(response.cookies.getAll().length, 0)
})

test('an unverified Discord invitation never generates a confirmed result', async t => {
  const secret = process.env.DISCORD_CLIENT_SECRET
  delete process.env.DISCORD_CLIENT_SECRET
  t.after(() => { if (secret !== undefined) process.env.DISCORD_CLIENT_SECRET = secret })
  const parameters = new URLSearchParams({ state, code: 'test-code', guild_id: guildId })
  const name = inviteStateCookie(origin)
  const cookie = createInviteAttempt({ state, verifier, guildId, locale: 'en' })
  const response = await completeInvite(new NextRequest(origin + '/api/auth/callback/discord?' + parameters, {
    headers: { Cookie: `${name}=${cookie}` },
  }))
  const redirect = new URL(response.headers.get('location')!)
  assert.equal(redirect.pathname, '/dashboard')
  assert.equal(redirect.searchParams.get('invite'), 'unverified')
  assert.equal(redirect.searchParams.has('invited'), false)
  assert.equal(response.cookies.has(cookieName(config, 'invite-result')), false)
  assert.equal(response.cookies.get(name)?.maxAge, 0)
})

test('settings guards reject invalid origins, unauthorized users and invalid authenticated requests', async () => {
  const token = 'test-patch-token'
  const session = seal(config, 'session', { accessToken: token, expiresAt: nowSeconds() + 600 })
  const cookie = `${cookieName(config, 'session')}=${session}`
  const req = (headers: HeadersInit, body = '{}') => new NextRequest(origin + '/api/dashboard/settings', { method: 'PATCH', headers, body })
  for (const [request, status, code] of [
    [req({ Origin: 'https://example.test' }), 403, 'invalid_origin'],
    [req({ Origin: origin, 'Accept-Language': 'en' }), 401, 'unauthorized'],
    [req({ Origin: origin, Cookie: cookie, 'Content-Type': 'text/plain' }), 415, 'invalid_content_type'],
    [req({ Origin: origin, Cookie: cookie, 'Content-Type': 'application/json' }), 400, 'invalid_request'],
    [req({ Origin: origin, Cookie: cookie, 'Content-Type': 'application/json' }, ' '.repeat(2049)), 413, 'request_too_large'],
  ] as const) {
    const response = await settings(request)
    assert.equal(response.status, status)
    assert.equal(response.headers.get('cache-control'), 'no-store')
    if (status === 401) assert.equal(response.headers.get('content-language'), 'en')
    assert.equal((await response.json()).code, code)
  }
  const invalidLogout = logout(new NextRequest(origin + '/api/auth/logout?locale=en', { method: 'POST', headers: { Origin: 'https://example.test' } }))
  assert.equal(invalidLogout.status, 403)
  const validLogout = logout(new NextRequest(origin + '/api/auth/logout?locale=en', { method: 'POST', headers: { Origin: origin } }))
  assert.equal(validLogout.headers.get('location'), origin + '/dashboard')
  assert.equal(validLogout.cookies.get(cookieName(config, 'session'))?.maxAge, 0)
})

test('settings rejects missing guild permissions and throttles before Discord calls', async t => {
  const session = seal(config, 'session', { accessToken: 'test-forbidden-guild-token', expiresAt: nowSeconds() + 600 })
  const req = () => new NextRequest(origin + '/api/dashboard/settings', {
    method: 'PATCH',
    headers: { Origin: origin, Cookie: `${cookieName(config, 'session')}=${session}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ guildId, changes: { musicEnabled: true } }),
  })
  const fetchStub = t.mock.method(globalThis, 'fetch', async (url: URL | string) => {
    if (String(url) === 'https://discord.com/api/v10/users/@me') return Response.json({ id: '1100000000000000003', username: 'fixture' })
    if (String(url) === 'https://discord.com/api/v10/users/@me/guilds?limit=200') return Response.json([{ id: guildId, name: 'Fixture server', permissions: '0' }])
    assert.fail('Only Discord identity lookups are expected')
  })
  for (let n = 0; n < 20; n++) {
    const response = await settings(req())
    assert.equal(response.status, 403)
    assert.equal((await response.json()).code, 'forbidden')
  }
  const limited = await settings(req())
  assert.equal(limited.status, 429)
  assert.ok(Number(limited.headers.get('retry-after')) > 0)
  assert.equal(fetchStub.mock.callCount(), 2, "the identity lookup is cached per viewer")
})

test('popup sign-in returns a private completion page and preserves the session', async t => {
  const start = beginLogin(new NextRequest(origin + '/api/auth/discord?locale=en&popup=1'))
  const cookie = start.cookies.get(cookieName(config, 'oauth'))!
  const attempt = readAttempt(config, cookie.value)!
  assert.equal(attempt.popup, true)
  const params = new URLSearchParams({ state: attempt.state, code: 'test-code' })
  t.mock.method(globalThis, 'fetch', async () => Response.json({ access_token: 'test-popup-access', token_type: 'Bearer', scope: 'identify guilds', expires_in: 600 }))
  const response = await completeLogin(new NextRequest(origin + '/api/auth/callback?' + params, {
    headers: { Cookie: cookie.name + '=' + cookie.value },
  }))
  assert.equal(response.status, 200)
  assert.equal(response.headers.get('location'), null)
  assert.equal(response.headers.get('cache-control'), 'no-store')
  assert.equal(readSession(config, response.cookies.get(cookieName(config, 'session'))?.value)?.accessToken, 'test-popup-access')
  const html = await response.text()
  assert.match(html, /window.close/)
  assert.match(html, /prism-discord-result/)
  assert.doesNotMatch(html, /test-popup-access/)
})

test('cancelled popup authorization does not grant a session', async () => {
  const start = beginLogin(new NextRequest(origin + '/api/auth/discord?locale=en&popup=1'))
  const cookie = start.cookies.get(cookieName(config, 'oauth'))!
  const response = await completeLogin(new NextRequest(origin + '/api/auth/callback?error=access_denied', {
    headers: { Cookie: cookie.name + '=' + cookie.value },
  }))
  assert.equal(response.status, 200)
  assert.equal(response.cookies.has(cookieName(config, 'session')), false)
  assert.equal(response.cookies.get(cookie.name)?.maxAge, 0)
  assert.match(await response.text(), /authorization could not be completed/)
})

test('same-tab OAuth returns to the clean URL for a legacy originating page', async t => {
  const start = beginLogin(new NextRequest(origin + '/api/auth/discord?locale=en&returnTo=%2Fen%2Fcommands'))
  const cookie = start.cookies.get(cookieName(config, 'oauth'))!
  const attempt = readAttempt(config, cookie.value)!
  assert.equal(attempt.returnTo, '/commands')
  t.mock.method(globalThis, 'fetch', async () => Response.json({ access_token: 'test-return-access', token_type: 'Bearer', scope: 'identify guilds', expires_in: 600 }))
  const response = await completeLogin(new NextRequest(origin + '/api/auth/callback?' + new URLSearchParams({state: attempt.state, code: 'test-code'}), {headers:{Cookie:cookie.name+'='+cookie.value}}))
  assert.equal(response.headers.get('location'), origin + '/commands?auth=success')
  assert.ok(response.cookies.get(cookieName(config, 'session')))
  const malicious = beginLogin(new NextRequest(origin + '/api/auth/discord?returnTo=https%3A%2F%2Fevil.example'))
  assert.equal(readAttempt(config, malicious.cookies.get(cookieName(config, 'oauth'))?.value)?.returnTo, undefined)
})

test('Session and invite cookies use Prism names', () => {
  assert.equal(cookieName({ secure: true }, 'session'), '__Host-prism-session')
  assert.equal(cookieName({ secure: false }, 'oauth'), 'prism-oauth')
  assert.equal(inviteStateCookie(origin), '__Host-prism-invite-state')
  assert.equal(inviteStateCookie('http://localhost:3000'), 'prism-invite-state')
})

import assert from 'node:assert/strict'
import { test } from 'node:test'
import { NextRequest } from 'next/server.js'
import { GET, PATCH } from '../app/api/dashboard/automod/route'
import { discordOAuthConfig } from '../lib/dashboard/config'
import { cookieName, nowSeconds, seal } from '../lib/dashboard/session'
import { GET as beginLogin } from '../app/api/auth/discord/route'
import { GET as completeLogin } from '../app/api/auth/callback/route'

const origin = 'https://prism-bot-community.vercel.app'
const botId = '1100000000000000001'
const guildId = '1100000000000000002'
const viewerId = '1100000000000000003'
const ruleId = '1100000000000000004'
const endpoint = '/guilds/' + guildId + '/auto-moderation/rules'
Object.assign(process.env, {
  DISCORD_APPLICATION_ID: botId,
  DISCORD_REDIRECT_URI: origin + '/api/auth/callback',
  DISCORD_BOT_TOKEN: 'fixture-bot',
  DISCORD_CLIENT_SECRET: 'fixture-secret',
  DASHBOARD_SESSION_SECRET: 'a1'.repeat(32),
})
const auth = discordOAuthConfig()!
const changes = { kind: 'mentions', enabled: true, mentionLimit: 5, detectRaids: true }

function request(accessToken: string | null, changes?: unknown, requestOrigin = origin) {
  const headers = new Headers()
  if (accessToken) headers.set('Cookie', cookieName(auth, 'session') + '=' + seal(auth, 'session', { accessToken, expiresAt: nowSeconds() + 600 }))
  if (changes !== undefined) {
    headers.set('Origin', requestOrigin)
    headers.set('Content-Type', 'application/json')
  }
  return new NextRequest(origin + '/api/dashboard/automod?guildId=' + guildId, changes === undefined
    ? { headers }
    : { headers, method: 'PATCH', body: JSON.stringify({ guildId, changes }) })
}

function identity(path: string, permissions = '32') {
  if (path === '/users/@me') return Response.json({ id: viewerId, username: 'fixture' })
  if (path === '/users/@me/guilds') return Response.json([{ id: guildId, name: 'Test server', permissions }])
}

test('requires a session, same-origin write and Manage Server before calling AutoMod', async t => {
  assert.equal((await GET(request(null))).status, 401)
  assert.equal((await PATCH(request('origin', changes, 'https://example.test'))).status, 403)
  assert.equal((await PATCH(request('body', { ...changes, mentionLimit: 51 }))).status, 400)
  const mock = t.mock.method(globalThis, 'fetch', async (url: string) => {
    const result = identity(new URL(url).pathname.replace('/api/v10', ''), '0')
    assert.ok(result, 'Bot requests must not run for a regular member')
    return result
  })
  assert.equal((await GET(request('viewer'))).status, 403)
  assert.equal(mock.mock.callCount(), 2)
})

test('creates only the selected filter and edits it without replacing configured actions or exemptions', async t => {
  const preserved = { id: ruleId, creator_id: botId, actions: [{ type: 1 }, { type: 2, metadata: { channel_id: viewerId } }], exempt_roles: [viewerId] }
  let rule: Record<string, unknown> | undefined
  const writes: string[] = []
  t.mock.method(globalThis, 'fetch', async (url: string, init?: RequestInit) => {
    const path = new URL(url).pathname.replace('/api/v10', '')
    const user = identity(path)
    if (user) return user
    assert.equal((init?.headers as Record<string, string>).Authorization, 'Bot fixture-bot')
    if (!init?.method) {
      assert.equal(path, endpoint)
      return Response.json(rule ? [rule] : [])
    }
    const body = JSON.parse(String(init.body))
    writes.push(init.method)
    assert.match((init.headers as Record<string, string>)['X-Audit-Log-Reason']!, new RegExp(viewerId))
    if (init.method === 'POST') {
      assert.equal(path, endpoint)
      assert.deepEqual(body, {
        name: 'Prism · Mention spam', enabled: true, trigger_type: 5, event_type: 1,
        actions: [{ type: 1 }], trigger_metadata: { mention_total_limit: 5, mention_raid_protection_enabled: true },
      })
      rule = { ...body, ...preserved }
    } else {
      assert.equal(path, endpoint + '/' + ruleId)
      assert.deepEqual(body, { enabled: false, trigger_metadata: { mention_total_limit: 10, mention_raid_protection_enabled: false } })
      rule = { ...rule, ...body }
    }
    return Response.json(rule)
  })
  const first = await PATCH(request('owner', changes))
  assert.equal(first.status, 200)
  assert.equal((await first.json()).rule.source, 'prism')
  const read = await GET(request('owner'))
  assert.equal(read.headers.get('cache-control'), 'no-store')
  assert.deepEqual((await read.json()).rules.map((filter: { source: string }) => filter.source), ['none', 'prism', 'none'])
  const second = await PATCH(request('owner', { ...changes, enabled: false, mentionLimit: 10, detectRaids: false }))
  assert.equal(second.status, 200)
  assert.equal((await second.json()).rule.enabled, false)
  assert.deepEqual(writes, ['POST', 'PATCH'])
})

test('enables Discord spam content without adding a mention rule and explains missing bot access', async t => {
  let botPermission = false
  t.mock.method(globalThis, 'fetch', async (url: string, init?: RequestInit) => {
    const path = new URL(url).pathname.replace('/api/v10', '')
    const user = identity(path)
    if (user) return user
    assert.equal(path, endpoint)
    if (!botPermission) return new Response(null, { status: 403 })
    if (!init?.method) return Response.json([])
    assert.equal(init.method, 'POST')
    const body = JSON.parse(String(init.body))
    assert.deepEqual(body, { name: 'Prism · Spam content', trigger_type: 3, event_type: 1, enabled: true, actions: [{ type: 1 }] })
    return Response.json({ ...body, id: ruleId, creator_id: botId, trigger_metadata: {} })
  })
  const missing = await GET(request('bot-access'))
  assert.equal(missing.status, 403)
  assert.match((await missing.json()).error, /Give Prism’s Discord role Manage Server/)
  botPermission = true
  const saved = await PATCH(request('bot-access', { kind: 'content', enabled: true }))
  assert.equal(saved.status, 200)
  assert.equal((await saved.json()).rule.blocks, true)
})

test('shows an existing Discord rule and rejects changes even if its name matches Prism', async t => {
  t.mock.method(globalThis, 'fetch', async (url: string, init?: RequestInit) => {
    const path = new URL(url).pathname.replace('/api/v10', '')
    const user = identity(path)
    if (user) return user
    assert.equal(path, endpoint)
    assert.equal(init?.method, undefined)
    return Response.json([{
      id: ruleId, name: 'Prism · Mention spam', creator_id: viewerId, trigger_type: 5, enabled: true, actions: [{ type: 2 }],
      trigger_metadata: { mention_total_limit: 7 },
    }])
  })
  const response = await GET(request('external'))
  const { rules } = await response.json()
  assert.deepEqual(rules[1], { kind: 'mentions', source: 'discord', enabled: true, blocks: false, mentionLimit: 7, detectRaids: false, alertChannelId: null, timeoutMinutes: 0 })
  assert.equal((await PATCH(request('external', changes))).status, 409)
})

test('limits repeated writes before calling Discord', async t => {
  t.mock.method(globalThis, 'fetch', async (url: string) => {
    const path = new URL(url).pathname.replace('/api/v10', '')
    return identity(path) ?? Response.json([])
  })
  for (let index = 0; index < 8; index++) {
    const response = await PATCH(request('limited', { kind: 'content', enabled: false }))
    assert.equal(response.status, 200)
  }
  const limited = await PATCH(request('limited', { kind: 'content', enabled: false }))
  assert.equal(limited.status, 429)
  assert.ok(Number(limited.headers.get('retry-after')) > 0)
})

test('Discord OAuth callback keeps a direct server module link', async t => {
  const returnTo = '/dashboard/' + guildId + '?view=anti-spam'
  const start = beginLogin(new NextRequest(origin + '/api/auth/discord?' + new URLSearchParams({ returnTo })))
  const attempt = start.cookies.get(cookieName(auth, 'oauth'))!
  const state = new URL(start.headers.get('location')!).searchParams.get('state')!
  t.mock.method(globalThis, 'fetch', async () => Response.json({
    access_token: 'fixture-user', token_type: 'Bearer', scope: 'identify guilds', expires_in: 3600,
  }))
  const response = await completeLogin(new NextRequest(origin + '/api/auth/callback?' + new URLSearchParams({ state, code: 'fixture' }), {
    headers: { Cookie: attempt.name + '=' + attempt.value },
  }))
  assert.equal(response.headers.get('location'), origin + returnTo + '&auth=success')
  assert.ok(response.cookies.has(cookieName(auth, 'session')))
})

test('Discord OAuth popup fallback keeps the module and appends the result to its query', async () => {
  const returnTo = '/dashboard/' + guildId + '?view=anti-spam'
  const start = beginLogin(new NextRequest(origin + '/api/auth/discord?' + new URLSearchParams({ returnTo, popup: '1' })))
  const attempt = start.cookies.get(cookieName(auth, 'oauth'))!
  const response = await completeLogin(new NextRequest(origin + '/api/auth/callback?error=access_denied', {
    headers: { Cookie: attempt.name + '=' + attempt.value },
  }))
  assert.equal(response.status, 200)
  const body = await response.text()
  assert.ok(body.includes('href="' + returnTo + '"'))
  assert.ok(body.includes(JSON.stringify(returnTo + '&auth=failed')))
})

test('protected roles sync only to AutoMod rules that Prism created', async t => {
  const { syncAutoModExemptRoles } = await import('../lib/discord/automod')
  const patched: { path: string; body: unknown }[] = []
  t.mock.method(globalThis, 'fetch', async (url: string, init?: RequestInit) => {
    const path = new URL(url).pathname.replace('/api/v10', '')
    if (!init?.method) return Response.json([
      { id: ruleId, name: 'Prism · Mention spam', creator_id: botId, trigger_type: 5, enabled: true, actions: [{ type: 1 }], trigger_metadata: {} },
      { id: '1100000000000000005', name: 'Discord keyword', creator_id: viewerId, trigger_type: 3, enabled: true, actions: [{ type: 1 }], trigger_metadata: {} },
    ])
    patched.push({ path, body: JSON.parse(String(init.body)) })
    return Response.json({})
  })
  const count = await syncAutoModExemptRoles({ discordBotId: botId, discordBotToken: 'fixture-bot' }, guildId, viewerId, [viewerId])
  assert.equal(count, 1)
  assert.deepEqual(patched, [{ path: endpoint + '/' + ruleId, body: { exempt_roles: [viewerId] } }])
})

test('scam links: creates a keyword rule with block, alert and timeout, ignoring other keyword rules', async t => {
  const channelId = '1100000000000000009'
  const other = { id: '1100000000000000008', name: 'Bad words', creator_id: viewerId, trigger_type: 1, enabled: true, actions: [{ type: 1 }], trigger_metadata: { keyword_filter: ['x'] } }
  let rule: Record<string, unknown> | undefined
  t.mock.method(globalThis, 'fetch', async (url: string, init?: RequestInit) => {
    const path = new URL(url).pathname.replace('/api/v10', '')
    const user = identity(path)
    if (user) return user
    if (!init?.method) return Response.json(rule ? [other, rule] : [other])
    const body = JSON.parse(String(init.body))
    if (init.method === 'POST') {
      assert.equal(body.name, 'Prism · Scam links')
      assert.equal(body.trigger_type, 1)
      assert.ok(body.trigger_metadata.regex_patterns.length <= 10 && body.trigger_metadata.regex_patterns.every((pattern: string) => pattern.length <= 260))
      assert.ok(body.trigger_metadata.allow_list.includes('discord.gift'))
      assert.deepEqual(body.actions.map((action: { type: number }) => action.type), [1, 2, 3])
      assert.deepEqual(body.actions[1].metadata, { channel_id: channelId })
      assert.deepEqual(body.actions[2].metadata, { duration_seconds: 3600 })
      rule = { ...body, id: ruleId, creator_id: botId }
    } else {
      assert.equal(path, endpoint + '/' + ruleId, 'edits Prism’s rule, not the server’s own keyword rule')
      assert.deepEqual(body.actions.map((action: { type: number }) => action.type), [1])
      rule = { ...rule, ...body }
    }
    return Response.json(rule)
  })
  const created = await PATCH(request('scam', { kind: 'scam', enabled: true, alertChannelId: channelId, timeoutMinutes: 60 }))
  assert.equal(created.status, 200)
  assert.deepEqual(await created.json().then(result => [result.rule.alertChannelId, result.rule.timeoutMinutes, result.rule.blocks]), [channelId, 60, true])
  const read = await GET(request('scam'))
  assert.deepEqual((await read.json()).rules.map((filter: { kind: string; source: string }) => [filter.kind, filter.source]), [['content', 'none'], ['mentions', 'none'], ['scam', 'prism']])
  const plain = await PATCH(request('scam', { kind: 'scam', enabled: true, alertChannelId: null, timeoutMinutes: 0 }))
  assert.equal((await plain.json()).rule.alertChannelId, null)
  assert.equal((await PATCH(request('scam', { kind: 'scam', enabled: true, alertChannelId: null, timeoutMinutes: 5 }))).status, 400, 'only listed timeouts')
})

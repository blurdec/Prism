import assert from 'node:assert/strict'
import test from 'node:test'
import { NextRequest } from 'next/server.js'
import { GET, POST } from '../app/api/dashboard/button-roles/route'
import { changeButtonRole, eligibleButtonRoles, rolePanelComponents, signRoleButton, verifyRoleButton } from '../lib/discord/button-roles'

const guildId = '100000000000000001'
const botId = '100000000000000002'
const roleId = '100000000000000003'
const actorId = '100000000000000004'
const moderatorId = '100000000000000005'
const restrictedId = '100000000000000006'
const botRoleId = '100000000000000007'
const userId = '100000000000000008'
const secret = 'ab'.repeat(32)
const config = { discordBotId: botId, discordBotToken: 'test-token' }

test('role buttons are bound to their server, role, and action', () => {
  const button = signRoleButton(guildId, roleId, 'add', secret)
  assert.deepEqual(verifyRoleButton(button, guildId, secret), { roleId, action: 'add' })
  assert.equal(verifyRoleButton(button, botId, secret), null)
  assert.equal(verifyRoleButton(button.replace(':add:', ':remove:'), guildId, secret), null)
  assert.equal(verifyRoleButton(button.replace(roleId, moderatorId), guildId, secret), null)
})

test('verification publishes one signed role grant while role panels retain both options', () => {
  const [verification] = rolePanelComponents(guildId, roleId, 'verification', secret)
  const [roles] = rolePanelComponents(guildId, roleId, 'roles', secret)
  assert.ok(verification && roles)
  assert.deepEqual(verification.components.map(button => [button.label, verifyRoleButton(button.custom_id, guildId, secret)]),
    [['✅ ยืนยันตัวตน · Verify', { roleId, action: 'verify' }]])
  const [withWhy] = rolePanelComponents(guildId, roleId, 'verification', secret, { why: true })
  assert.deepEqual(withWhy?.components.map(button => button.custom_id).slice(1), ['prism:verify:why'])
  assert.equal(verifyRoleButton('prism:verify:why', guildId, secret), null, 'the why button grants nothing')
  assert.deepEqual(roles.components.map(button => [button.label, verifyRoleButton(button.custom_id, guildId, secret)?.action]),
    [['Get role', 'add'], ['Remove role', 'remove']])
})

test('only ordinary roles below Prism and the publisher can be offered or changed', async t => {
  const guild = `/api/v10/guilds/${guildId}`
  let rolePermissions = '0'
  const mutations: string[] = []
  t.mock.method(globalThis, 'fetch', async (url: string | URL | Request, init?: RequestInit) => {
    const path = new URL(String(url)).pathname
    if (path === guild) return Response.json({ owner_id: actorId })
    if (path.endsWith('/roles')) return Response.json([
      { id: guildId, name: '@everyone', position: 0, managed: false, permissions: '0' },
      { id: botRoleId, name: 'Prism', position: 10, managed: true, permissions: String(1n << 28n) },
      { id: roleId, name: 'Community', position: 1, managed: false, permissions: rolePermissions },
      { id: moderatorId, name: 'Moderator', position: 2, managed: false, permissions: String(1n << 28n) },
      { id: restrictedId, name: 'Restricted', position: 3, managed: false, permissions: '0' },
    ])
    if (path.endsWith('/channels')) return Response.json([{ permission_overwrites: [{ type: 0, id: restrictedId, allow: '0', deny: '2048' }] }])
    if (path.endsWith(`/members/${botId}`)) return Response.json({ roles: [botRoleId] })
    if (path.endsWith(`/members/${actorId}`)) return Response.json({ roles: [] })
    if (path === `${guild}/members/${userId}/roles/${roleId}`) {
      mutations.push(init?.method ?? '')
      return new Response(null, { status: 204 })
    }
    throw new Error('Unexpected Discord request')
  })
  assert.deepEqual(await eligibleButtonRoles(config, guildId, actorId), [{ id: roleId, name: 'Community' }])
  for (const action of ['add', 'remove', 'verify'] as const) {
    const customId = signRoleButton(guildId, roleId, action, secret)
    assert.equal(await changeButtonRole(config, secret, { customId, guildId, userId }), { add: 'added', remove: 'removed', verify: 'verified' }[action])
  }
  const customId = signRoleButton(guildId, roleId, 'add', secret)
  rolePermissions = '8'
  assert.equal(await changeButtonRole(config, secret, { customId, guildId, userId }), 'unavailable')
  assert.deepEqual(mutations, ['PUT', 'DELETE', 'PUT'])
})

test('panel options and publishing are protected before any call to Discord', async t => {
  const origin = 'https://prism-bot-community.vercel.app'
  t.mock.method(globalThis, 'fetch', () => { throw new Error('Unexpected outbound request') })
  const env = {
    DISCORD_APPLICATION_ID: botId, DISCORD_CLIENT_SECRET: 'test-secret', DISCORD_BOT_TOKEN: 'test-token',
    DISCORD_REDIRECT_URI: origin + '/api/auth/callback', DASHBOARD_SESSION_SECRET: secret,
  }
  for (const [key, value] of Object.entries(env)) {
    const previous = process.env[key]
    process.env[key] = value
    t.after(() => { if (previous === undefined) delete process.env[key]; else process.env[key] = previous })
  }
  const url = `${origin}/api/dashboard/button-roles?guildId=${guildId}`
  assert.equal((await GET(new NextRequest(url))).status, 401)
  assert.equal((await POST(new NextRequest(url, { method: 'POST', headers: { Origin: 'https://other.invalid' } }))).status, 403)
  assert.equal((await POST(new NextRequest(url, { method: 'POST', headers: { Origin: origin } }))).status, 401)
})

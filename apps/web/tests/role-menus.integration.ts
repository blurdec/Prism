import assert from 'node:assert/strict'
import test from 'node:test'
import { changeMenuRoles, roleMenuComponents, verifyRoleMenu } from '../lib/discord/button-roles'

const guildId = '200000000000000001'
const botId = '200000000000000002'
const botRoleId = '200000000000000007'
const userId = '200000000000000008'
const red = '200000000000000010'
const blue = '200000000000000011'
const staff = '200000000000000012'
const secret = 'cd'.repeat(32)
const config = { discordBotId: botId, discordBotToken: 'test-token' }
const roles = [{ id: red, name: 'Red' }, { id: blue, name: 'Blue' }]
const message = (multi: boolean) => ({ components: roleMenuComponents(guildId, roles, multi, secret) })
const customId = (multi: boolean) => message(multi).components[0]!.components[0]!.custom_id

test('a role menu is bound to its server, mode and exact role list', () => {
  const [row] = roleMenuComponents(guildId, roles, true, secret)
  const select = row!.components[0]!
  assert.equal(select.type, 3)
  assert.equal(select.max_values, 2)
  assert.ok(select.custom_id.length <= 100)
  assert.deepEqual(verifyRoleMenu(select.custom_id, guildId, message(true), secret), { roleIds: [red, blue], multi: true })
  assert.equal(roleMenuComponents(guildId, roles, false, secret)[0]!.components[0]!.max_values, 1)
  assert.equal(verifyRoleMenu(select.custom_id, botId, message(true), secret), null, 'another server')
  const tampered = structuredClone(message(true))
  tampered.components[0]!.components[0]!.options.push({ label: 'Staff', value: staff })
  assert.equal(verifyRoleMenu(select.custom_id, guildId, tampered, secret), null, 'an added option breaks the signature')
  assert.equal(verifyRoleMenu(select.custom_id.replace(':m:', ':s:'), guildId, message(true), secret), null, 'mode is signed')
})

function discord(t: test.TestContext, rolePermissions = '0') {
  const changes: string[] = []
  t.mock.method(globalThis, 'fetch', async (url: string | URL | Request, init?: RequestInit) => {
    const path = new URL(String(url)).pathname.replace('/api/v10', '')
    if (path === `/guilds/${guildId}`) return Response.json({ owner_id: '200000000000000099' })
    if (path.endsWith('/roles') && !init?.method) return Response.json([
      { id: guildId, name: '@everyone', position: 0, managed: false, permissions: '0' },
      { id: botRoleId, name: 'Prism', position: 10, managed: true, permissions: String(1n << 28n) },
      { id: red, name: 'Red', position: 1, managed: false, permissions: rolePermissions },
      { id: blue, name: 'Blue', position: 2, managed: false, permissions: '0' },
    ])
    if (path.endsWith('/channels')) return Response.json([])
    if (path.endsWith(`/members/${botId}`)) return Response.json({ roles: [botRoleId] })
    const match = path.match(new RegExp(`^/guilds/${guildId}/members/${userId}/roles/(\\d+)$`))
    if (match) {
      assert.match(new Headers(init?.headers).get('X-Audit-Log-Reason') ?? '', /Prism%20role%20menu/)
      changes.push(`${init?.method} ${match[1]}`)
      return new Response(null, { status: 204 })
    }
    throw new Error('Unexpected Discord request ' + path)
  })
  return changes
}

test('a multi-select menu adds chosen roles and removes unselected ones it owns', async t => {
  const changes = discord(t)
  const result = await changeMenuRoles(config, secret, { customId: customId(true), guildId, userId, message: message(true), held: [red, staff], selected: [blue] })
  assert.deepEqual(result, { added: [blue], removed: [red], failed: 0 })
  assert.deepEqual(changes, [`PUT ${blue}`, `DELETE ${red}`], 'Staff is not in the menu and stays untouched')
})

test('choosing what you already have changes nothing', async t => {
  const changes = discord(t)
  assert.deepEqual(await changeMenuRoles(config, secret, { customId: customId(true), guildId, userId, message: message(true), held: [red], selected: [red] }),
    { added: [], removed: [], failed: 0 })
  assert.deepEqual(changes, [])
})

test('a one-role menu swaps the role, and roles outside the menu or too many choices are refused', async t => {
  const changes = discord(t)
  assert.deepEqual(await changeMenuRoles(config, secret, { customId: customId(false), guildId, userId, message: message(false), held: [red], selected: [blue] }),
    { added: [blue], removed: [red], failed: 0 })
  assert.equal(await changeMenuRoles(config, secret, { customId: customId(false), guildId, userId, message: message(false), held: [], selected: [red, blue] }), 'unavailable')
  assert.equal(await changeMenuRoles(config, secret, { customId: customId(true), guildId, userId, message: message(true), held: [], selected: [staff] }), 'unavailable')
  assert.equal(changes.length, 2)
})

test('a role that became privileged after publishing is skipped', async t => {
  const changes = discord(t, '8') // Red now has Administrator
  assert.deepEqual(await changeMenuRoles(config, secret, { customId: customId(true), guildId, userId, message: message(true), held: [], selected: [red, blue] }),
    { added: [blue], removed: [], failed: 0 })
  assert.deepEqual(changes, [`PUT ${blue}`])
})

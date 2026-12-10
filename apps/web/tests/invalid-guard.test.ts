import assert from 'node:assert/strict'
import test from 'node:test'
import { createInvalidGuard } from '../lib/discord/invalid-guard'
import { buildBotInviteUrl } from '../lib/discord/invite'
import { permissionBits } from '../lib/discord/permissions'

test('Discord calls pause after too many rejected requests and resume after 10 minutes', () => {
  let now = 0
  const guard = createInvalidGuard(() => now, 3)
  for (const status of [200, 403, 404, 429]) guard.record(status)
  assert.equal(guard.blocked(), false, '200 and 404 do not count')
  guard.record(401)
  assert.equal(guard.blocked(), true)
  now += 10 * 60_000
  assert.equal(guard.blocked(), false)
})

test('the invite asks for everyday feature permissions, including events and polls, but no moderation powers', () => {
  const url = buildBotInviteUrl('1000000000000000001', { origin: 'https://example.com', state: 's', challenge: 'c' })!
  const bits = BigInt(url.searchParams.get('permissions')!)
  for (const name of ['MANAGE_MESSAGES', 'MOVE_MEMBERS', 'MANAGE_WEBHOOKS', 'CREATE_EVENTS', 'SEND_POLLS'] as const) {
    assert.notEqual(bits & permissionBits[name], 0n, name)
  }
  assert.equal(bits & (permissionBits.ADMINISTRATOR | permissionBits.BAN_MEMBERS | permissionBits.MANAGE_GUILD), 0n, 'no moderation powers by default')
})

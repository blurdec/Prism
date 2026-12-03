import assert from 'node:assert/strict'
import test from 'node:test'
import { buildInviteInsights, ticketRange } from '../lib/dashboard/insights'

test('ticket analytics only accepts a fixed reporting period', () => {
  assert.equal(ticketRange(null), 30)
  for (const range of [7, 30, 90]) assert.equal(ticketRange(String(range)), range)
  for (const invalid of ['', '7.0', '-1', '365', '100 OR 1=1']) assert.equal(ticketRange(invalid), null)
})

test('invite insights excludes expired or exhausted links and keeps invite codes private', () => {
  const now = Date.parse('2026-12-03T12:00:00Z')
  const inviter = { id: '1400000000000000001', username: 'community' }
  assert.deepEqual(buildInviteInsights([
    { inviter, uses: 3, max_uses: 0, code: 'private' },
    { inviter, uses: 2, max_uses: 10, code: 'secret' },
    { uses: 1 },
    { inviter, uses: 9, expires_at: '2026-12-03T11:00:00Z' },
    { inviter, uses: 7, max_age: 60, created_at: '2026-12-03T10:00:00Z' },
    { inviter, uses: 8, max_uses: 8 },
    { inviter, uses: 9, type: 1 },
    { inviter, uses: -1 },
  ], now), {
    links: 3, uses: 6, unknownUses: 1, unknownLinks: 1,
    inviters: [{ id: inviter.id, name: inviter.username, uses: 5, links: 2 }],
  })
})

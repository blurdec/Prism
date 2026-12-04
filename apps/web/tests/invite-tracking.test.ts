import assert from 'node:assert/strict'
import test from 'node:test'
import { matchInviteJoin, parseInviteSnapshot, parseInviteTrackingSetting } from '../lib/dashboard/invite-tracking'

const inviter = '1400000000000000001'
const other = '1400000000000000002'
const before = { a: { uses: 3, inviterId: inviter }, b: { uses: 1, inviterId: other } }

test('invite tracking only attributes a single increment on an unchanged set of links', () => {
  assert.equal(matchInviteJoin(before, { ...before, a: { uses: 4, inviterId: inviter } }), inviter)
  assert.equal(matchInviteJoin(before, { ...before, a: { uses: 5, inviterId: inviter } }), null)
  assert.equal(matchInviteJoin(before, { a: { uses: 4, inviterId: inviter }, b: { uses: 2, inviterId: other } }), null)
  assert.equal(matchInviteJoin(before, { a: { uses: 4, inviterId: inviter } }), null)
  assert.equal(matchInviteJoin(before, { ...before, c: { uses: 1, inviterId: inviter } }), null)
  assert.equal(matchInviteJoin(before, { a: { uses: 4, inviterId: inviter }, b: { uses: 0, inviterId: other } }), null)
  assert.equal(matchInviteJoin(before, { ...before, a: { uses: 4, inviterId: other } }), null)
  assert.equal(matchInviteJoin(null, before), null)
})

test('invite tracking snapshot requires usage counters and drops raw invite codes', () => {
  const keyFor = () => 'hashed'
  assert.deepEqual(parseInviteSnapshot([{ code: 'secret-code', uses: 1, inviter: { id: inviter } }, { type: 2 }], keyFor),
    { hashed: { uses: 1, inviterId: inviter } })
  assert.equal(parseInviteSnapshot([{ code: 'secret-code' }], keyFor), null)
  assert.equal(parseInviteSnapshot([{ code: 'secret-code', uses: -1 }], keyFor), null)
  assert.equal(parseInviteSnapshot({ invites: [] }, keyFor), null)
  assert.equal(parseInviteTrackingSetting({ enabled: false }), false)
  assert.equal(parseInviteTrackingSetting({ enabled: true, extra: 1 }), null)
})

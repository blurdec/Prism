import assert from 'node:assert/strict'
import { test } from 'node:test'
import { memberModule, memberOption, memberQuery } from '../lib/dashboard/members'

test('the member picker treats pasted IDs and mentions as IDs and everything else as a name search', () => {
  assert.deepEqual(memberQuery('1400000000000000024'), { kind: 'id', id: '1400000000000000024' })
  assert.deepEqual(memberQuery(' <@!1400000000000000024> '), { kind: 'id', id: '1400000000000000024' })
  assert.deepEqual(memberQuery('@alice'), { kind: 'name', text: 'alice' })
  assert.deepEqual(memberQuery('140000'), { kind: 'name', text: '140000' }, 'a partial ID is a name search')
  assert.equal(memberQuery('   '), null)
  assert.equal(memberQuery('x'.repeat(33)), null)
  assert.equal(memberQuery(['alice']), null)
})

test('only Prism Manager modules let managers search members', () => {
  assert.equal(memberModule('cases'), 'cases')
  assert.equal(memberModule('shards'), 'shards')
  assert.equal(memberModule('antiNuke'), null)
  assert.equal(memberModule('__proto__'), null)
  assert.equal(memberModule(undefined), null)
})

test('a member is shown by nickname, then display name, then username', () => {
  const user = { id: '1400000000000000024', username: 'alice', global_name: 'Alice A', avatar: null }
  assert.equal(memberOption({ user, nick: 'Captain' })?.name, 'Captain')
  assert.equal(memberOption({ user, nick: '  ' })?.name, 'Alice A')
  assert.equal(memberOption({ user: { ...user, global_name: null } })?.name, 'alice')
  assert.equal(memberOption({ user: { ...user, avatar: '../../evil' } })?.avatarUrl, null, 'only real avatar hashes become URLs')
  assert.equal(memberOption({ user: { ...user, avatar: 'a_' + 'b'.repeat(32) } })?.avatarUrl, `https://cdn.discordapp.com/avatars/${user.id}/a_${'b'.repeat(32)}.webp?size=64`)
  assert.equal(memberOption({ user: { ...user, id: '12' } }), null)
  assert.equal(memberOption(null), null)
})

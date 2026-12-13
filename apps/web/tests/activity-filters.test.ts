import assert from 'node:assert/strict'
import test from 'node:test'
import { parseActivityFilters } from '../lib/dashboard/activity-filters'

test('activity filters use bounded periods, recognized groups and positive IDs', () => {
  assert.deepEqual(parseActivityFilters({}), { group: 'all', days: 30, actorId: null, before: null })
  assert.deepEqual(parseActivityFilters({ group: 'tickets', days: '90', actor: ' 1400000000000000001 ', before: '9223372036854775807' }),
    { group: 'tickets', days: 90, actorId: '1400000000000000001', before: '9223372036854775807' })
  for (const query of [
    { after: '0' }, { after: '3', before: '4' }, { after: ['1'] },
    { days: ['7', '30'] }, { days: '365' }, { group: '__proto__' }, { actor: '14,5' },
    { before: '9223372036854775808' }, { before: '0' }, { before: '1 OR 1=1' },
  ]) assert.equal(parseActivityFilters(query), null)
})

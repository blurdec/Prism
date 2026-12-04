import assert from 'node:assert/strict'
import test from 'node:test'
import { parseShop, shopIsOpen } from '../lib/community/shop'

const rule = { enabled: true, channelId: '1400000000000000002', zone: 'Asia/Bangkok', days: [1], opens: '22:00', closes: '02:00', openName: 'shop-open', closedName: 'shop-closed' }

test('overnight shop hours carry into the next day in the chosen time zone', () => {
  assert.equal(shopIsOpen(rule, new Date('2026-12-07T14:59:00Z')), false)
  assert.equal(shopIsOpen(rule, new Date('2026-12-07T15:00:00Z')), true)
  assert.equal(shopIsOpen(rule, new Date('2026-12-07T18:59:00Z')), true)
  assert.equal(shopIsOpen(rule, new Date('2026-12-07T19:00:00Z')), false)
})

test('shop schedules reject ambiguous hours and channel names Discord normalizes', () => {
  assert.ok(parseShop(rule))
  for (const changes of [{ zone: 'Arbitrary' }, { opens: '22:1' }, { days: [1, 1] }, { openName: 'Shop open' }, { opens: rule.closes }, { closedName: rule.openName }]) {
    assert.equal(parseShop({ ...rule, ...changes }), null)
  }
})

import assert from 'node:assert/strict'
import test from 'node:test'
import { composeRequest } from '../lib/dashboard/request-composer'
import { ticketDailyCsv } from '../lib/dashboard/insights'

test('payment drafts require a positive decimal amount and stay pending manual review', () => {
  const draft = { kind: 'payment' as const, reference: 'ORD-1', amount: '15.25', details: 'Notify @everyone or <@123>' }
  const text = composeRequest(draft)
  assert.match(text ?? '', /THB\s+15\.25/)
  assert.match(text ?? '', /awaiting manual confirmation/)
  assert.doesNotMatch(text ?? '', /@everyone|<@123>/)
  for (const amount of ['0', '0.00', 'Infinity', '5e2', '1.001', '-1']) assert.equal(composeRequest({ ...draft, amount }), null)
  assert.equal(composeRequest({ ...draft, kind: 'order', amount: '' })?.includes('Amount'), false)
})

test('ticket export contains only dated aggregate counts', () => {
  assert.equal(ticketDailyCsv([{ day: '2026-12-04', opened: 3, closed: 2 }]), 'date_utc,opened,closed\r\n2026-12-04,3,2\r\n')
})

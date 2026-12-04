import assert from 'node:assert/strict'
import test from 'node:test'
import { faqPayload, maxFaqEntries, parseFaq } from '../lib/community/faq'

const channelId = '1400000000000000001'
const entry = { question: 'Where are the rules?', answer: 'Read the welcome channel.' }

test('FAQ validates the channel, list size and contents shown to Discord', () => {
  assert.deepEqual(parseFaq({ channelId, entries: [{ ...entry, question: '  Where are the rules?  ' }] }), { channelId, entries: [entry] })
  assert.equal(parseFaq({ channelId, entries: [] }), null)
  assert.equal(parseFaq({ channelId, entries: Array.from({ length: maxFaqEntries + 1 }, () => entry) }), null)
  assert.equal(parseFaq({ channelId, entries: [{ ...entry, question: 'two\nlines' }] }), null)
  assert.equal(parseFaq({ channelId, entries: [{ ...entry, answer: ' '.repeat(3) }] }), null)
  assert.equal(parseFaq({ channelId: 'abc', entries: [entry] }), null)
})

test('FAQ renders a Components V2 container with mentions suppressed', () => {
  const message = faqPayload([{ question: 'What is *this*?', answer: 'Ask <@123> or @everyone.' }])
  assert.equal(message.flags, 32768)
  assert.deepEqual(message.allowed_mentions, { parse: [] })
  assert.deepEqual(message.components[0]?.components.map(part => part.content),
    ['## Frequently asked questions', '**What is \\*this\\*?**\nAsk <@123> or @everyone.'])
})

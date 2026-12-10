import assert from 'node:assert/strict'
import test from 'node:test'
import { crc16, promptPayId, promptPayPayload } from '../lib/premium/promptpay'

test('reads PromptPay IDs as a mobile number or a 13-digit ID only', () => {
  assert.deepEqual(promptPayId('081-234-5678'), { kind: 'phone', digits: '0812345678' })
  assert.deepEqual(promptPayId('1234567890123'), { kind: 'tax', digits: '1234567890123' })
  assert.equal(promptPayId('12345'), null)
  assert.equal(promptPayId(undefined), null)
})

test('builds an EMVCo PromptPay payload with amount and a valid CRC', () => {
  assert.equal(crc16('123456789'), '29B1') // CRC-16/CCITT-FALSE check value
  const payload = promptPayPayload(promptPayId('0812345678')!, 7937)
  assert.equal(payload.slice(0, -4),
    '000201010212' + '2937' + '0016A000000677010111' + '01130066812345678' + '5303764' + '540579.37' + '5802TH' + '6304')
  assert.equal(payload.slice(-4), crc16(payload.slice(0, -4)))
  assert.match(promptPayPayload(promptPayId('1234567890123')!, 79000), /0213123456789012353037645406790\.005802TH6304/)
})

import assert from 'node:assert/strict'
import { test } from 'node:test'
import { receiptText, transact } from '../components/product/wallet'

test('demo receipts render both new translations and older Thai entries', () => {
  assert.equal(receiptText({ th: 'รับรายวัน', en: 'Daily reward' }, 'th'), 'รับรายวัน')
  assert.equal(receiptText({ th: 'รับรายวัน', en: 'Daily reward' }, 'en'), 'Daily reward')
  assert.equal(receiptText('รับ 120 เครดิตแล้ว', 'en'), 'Received 120 credits')
  assert.equal(receiptText('ดาว / สายฟ้า / เพชร · ลองใหม่รอบหน้า', 'en'), 'Star / Lightning / Diamond · Try again next round')
  assert.equal(receiptText('ออกก้อย · ทายถูก', 'en'), 'Tails · Correct')
  assert.equal(receiptText('Prism Heart', 'en'), 'Prism Heart')
})

test('replaying a receipt in another locale returns the original result', () => {
  const original = transact('test-receipt', { th: 'สุ่มการ์ด', en: 'Card draw' }, 5, () => ({ payout: 0, result: 'Prism Heart' }))
  const repeated = transact('test-receipt', 'Card draw', 5, () => {
    throw new Error('A replay must not run the outcome again')
  })

  assert.equal(original.entry?.delta, -5)
  assert.equal(repeated.replay, true)
  assert.equal(repeated.entry, original.entry)
})

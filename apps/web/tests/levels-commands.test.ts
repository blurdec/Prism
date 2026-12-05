import assert from 'node:assert/strict'
import { test } from 'node:test'
import { levelsText, rankText } from '../lib/community/levels'

test('/rank answers in Thai by default and English for en', () => {
  const rank = { xp: 150, level: 1, rank: 2, members: 9 }
  assert.match(rankText('th', rank), /^\*\*เลเวล 1\*\* · 150 Light · อันดับ #2 จาก 9/)
  assert.match(rankText('en', rank), /^\*\*Level 1\*\* · 150 Light · rank #2 of 9/)
  assert.match(rankText('th', null), /ยังไม่มี Light/)
})

test('/levels lists the top members as mentions with your own rank, or says nobody has Light yet', () => {
  const text = levelsText('en', [{ userId: '123456789012345678', level: 3, xp: 1200 }], { xp: 10, level: 0, rank: 4, members: 4 })
  assert.match(text, /1\. <@123456789012345678> · Level 3 · 1,200 Light/)
  assert.match(text, /Your rank: #4 of 4$/)
  assert.match(levelsText('th', [], null), /ยังไม่มีใครได้ Light/)
})

test('ticket button replies are Thai by default, English for en, and keep channel mentions', async () => {
  const { ticketReply } = await import('../lib/community/tickets')
  assert.equal(ticketReply('th', 'Your ticket is open: <#123456789012345678>'), 'เปิดทิกเก็ตแล้ว: <#123456789012345678>')
  assert.equal(ticketReply('th', 'Only the staff team can claim tickets.'), 'รับเรื่องได้เฉพาะทีมดูแล')
  assert.equal(ticketReply('en', 'Only the staff team can claim tickets.'), 'Only the staff team can claim tickets.')
  assert.equal(ticketReply('th', 'Something new'), 'Something new')
})

test('/shards and /chamber replies are Thai by default and unknown text stays English', async () => {
  const { toolReply } = await import('../lib/community/tool-replies')
  assert.equal(toolReply('th', 'You have **1,200 Shards** · rank #3 in this server.'), 'คุณมี **1,200 Shards** · อันดับ #3 ในเซิร์ฟเวอร์')
  assert.equal(toolReply('th', 'You have **0 Shards**.'), 'คุณมี **0 Shards**')
  assert.equal(toolReply('th', 'The coin landed on **tails**. You lost 50 Shards. Balance: 950 Shards.'), 'เหรียญออก **ก้อย** คุณเสีย 50 Shards ยอดคงเหลือ: 950 Shards')
  assert.equal(toolReply('th', 'The die rolled **4**. You won **200 Shards**! Balance: 1,250 Shards.'), 'ลูกเต๋าออก **4** คุณชนะ **200 Shards**! ยอดคงเหลือ: 1,250 Shards')
  assert.equal(toolReply('th', 'Your Chamber now fits 5 members.'), 'Chamber ของคุณรับได้ 5 คนแล้ว')
  assert.equal(toolReply('en', 'Your Chamber now fits 5 members.'), 'Your Chamber now fits 5 members.')
  assert.equal(toolReply('th', 'Reminder set.'), 'Reminder set.')
})

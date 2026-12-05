import assert from 'node:assert/strict'
import { test } from 'node:test'
import { cardPool } from '../components/cards/catalog'
import { cardPrices, cardsCommand, drawText, inventoryText, isPack, notEnoughText } from '../lib/cards/discord'

test('/cards offers draw with the two catalog packs, inventory and trade', () => {
  assert.deepEqual(cardsCommand.options?.map(option => option.name), ['draw', 'inventory', 'trade'])
  assert.deepEqual(cardPrices, { holo: 100, prism: 300 })
  assert.ok(isPack('prism'))
  assert.equal(isPack('gold'), false)
})

test('draw and inventory replies are Thai by default and count duplicate copies', () => {
  const card = cardPool[7]
  assert.match(drawText('th', card, 1, 200), /^ได้การ์ด \*\*หัวใจปริซึม \(Prism Heart\)\*\* · Prism Mythic · N-008\nการ์ดใหม่/)
  assert.match(drawText('en', card, 2, 1), /You now own 2 copies\. · Balance: 1 Shard$/)
  const inventory = inventoryText('en', [{ cardId: 'N-001', copies: 3 }, { cardId: 'N-008', copies: 1 }, { cardId: 'X-999', copies: 1 }])
  assert.equal(inventory, '**Your collection** · 2/8 cards\nN-008 · **Prism Heart** · Prism Mythic\nN-001 · **Static Shard** · Common ×3')
  assert.match(inventoryText('th', []), /ยังไม่มีการ์ด/)
  assert.equal(notEnoughText('en', 300, 120), 'You need 300 Shards to open this pack. Balance: 120 Shards.')
})

import assert from 'node:assert/strict'
import test from 'node:test'
import { blackjackButtons, blackjackDeck, handValue, parseBlackjackButton, playBlackjack } from '../lib/community/blackjack'

const secret = 'ab'.repeat(32)
const guild = '123456789012345678'
const user = '223456789012345678'

test('hand values count aces as 1 or 11', () => {
  assert.equal(handValue(['A♠', 'K♥']), 21)
  assert.equal(handValue(['A♠', 'A♥', '9♦']), 21)
  assert.equal(handValue(['K♠', 'Q♥', '5♦']), 25)
})

test('the deck is a full shuffled deck, the same for the same round', () => {
  const deck = blackjackDeck('323456789012345678', secret)
  assert.equal(new Set(deck).size, 52)
  assert.deepEqual(deck, blackjackDeck('323456789012345678', secret))
  assert.notDeepEqual(deck, blackjackDeck('323456789012345679', secret))
})

test('rounds deal player, dealer, player, dealer and settle by the usual rules', () => {
  const deck = ['10♠', '9♥', '7♦', '10♣', '5♠', '2♥', '10♦', ...Array(45).fill('2♠')]
  const playing = playBlackjack(deck, { round: '1', bet: 50, taken: 2 }, false)
  assert.equal(playing.finished, false)
  assert.deepEqual(playing.dealer, ['9♥'])
  assert.deepEqual(playBlackjack(deck, { round: '1', bet: 50, taken: 2 }, true), { player: ['10♠', '7♦'], dealer: ['9♥', '10♣'], finished: true, payout: 0, outcome: 'lose' })
  assert.equal(playBlackjack(deck, { round: '1', bet: 50, taken: 3 }, false).outcome, 'bust')
  const natural = ['A♠', '9♥', 'K♦', '8♣', ...Array(48).fill('2♠')]
  assert.deepEqual(playBlackjack(natural, { round: '1', bet: 50, taken: 2 }, false).payout, 125)
  const dealerBusts = ['10♠', '10♥', '8♦', '6♣', 'K♠', ...Array(47).fill('2♠')]
  assert.deepEqual(playBlackjack(dealerBusts, { round: '1', bet: 50, taken: 2 }, true).payout, 100)
})

test('only the player who started the round can press its signed buttons', () => {
  const state = { round: '323456789012345678', bet: 50, taken: 2 }
  const id = blackjackButtons(guild, user, state, secret, false)[0]!.components[0]!.custom_id
  assert.ok(id.length <= 100)
  assert.deepEqual(parseBlackjackButton(id, guild, user, secret), { action: 'hit', state })
  assert.equal(parseBlackjackButton(id, guild, '423456789012345678', secret), null)
  assert.equal(parseBlackjackButton(id.replace(':50:', ':99:'), guild, user, secret), null)
})

import { createHmac, timingSafeEqual } from 'node:crypto'

// /blackjack without stored game state. The round's deck is shuffled from a secret-keyed hash of the round id, so
// every button press can rebuild the same deck; the buttons carry the round id, the bet and how many cards the
// player has taken, signed so they cannot be edited. Money moves twice at most: the bet is taken when the round
// starts (key bj:<round>) and the payout is made once when it ends (key bj:<round>:end), so pressing a button
// again, or an old button, never pays twice.

export const blackjackPrefix = 'prism:bj:'
export type BlackjackState = { round: string; bet: number; taken: number }

const ranks = ['A', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K'] as const
const suits = ['♠', '♥', '♦', '♣'] as const

/** A full 52-card deck, shuffled the same way every time for the same round and secret. */
export function blackjackDeck(round: string, secret: string): string[] {
  const deck = suits.flatMap(suit => ranks.map(rank => `${rank}${suit}`))
  let block = Buffer.alloc(0)
  let counter = 0
  let offset = 0
  const next = () => {
    if (offset + 4 > block.length) {
      block = createHmac('sha256', Buffer.from(secret, 'hex')).update(`prism-blackjack-v1\0${round}\0${counter++}`).digest()
      offset = 0
    }
    const value = block.readUInt32BE(offset)
    offset += 4
    return value
  }
  for (let i = deck.length - 1; i > 0; i--) {
    const j = next() % (i + 1)
    ;[deck[i], deck[j]] = [deck[j]!, deck[i]!]
  }
  return deck
}

/** Best total of a hand: aces count 11 unless that busts. */
export function handValue(cards: readonly string[]) {
  let total = 0
  let aces = 0
  for (const card of cards) {
    const rank = card.slice(0, -1)
    if (rank === 'A') { total += 11; aces++ }
    else total += ['J', 'Q', 'K'].includes(rank) ? 10 : Number(rank)
  }
  while (total > 21 && aces) { total -= 10; aces-- }
  return total
}

export type BlackjackView = {
  player: string[]; dealer: string[]; finished: boolean
  /** Shards returned to the player when the round ends: 0 lost, bet back on a push, 2× a win, 2.5× a natural. */
  payout: number
  outcome: 'playing' | 'natural' | 'win' | 'push' | 'lose' | 'bust'
}

/** The round after the player has taken `taken` cards, standing if `stand`. The player draws first, then the dealer. */
export function playBlackjack(deck: readonly string[], state: BlackjackState, stand: boolean): BlackjackView {
  // Deal order: player, dealer, player, dealer, then the player's extra cards, then the dealer's.
  const player = [deck[0]!, deck[2]!, ...deck.slice(4, 4 + state.taken - 2)]
  const dealer = [deck[1]!, deck[3]!]
  const playerTotal = handValue(player)
  if (player.length === 2 && playerTotal === 21) {
    const push = handValue(dealer) === 21
    return { player, dealer, finished: true, payout: push ? state.bet : Math.floor(state.bet * 2.5), outcome: push ? 'push' : 'natural' }
  }
  if (playerTotal > 21) return { player, dealer, finished: true, payout: 0, outcome: 'bust' }
  if (!stand && playerTotal < 21) return { player, dealer: [dealer[0]!], finished: false, payout: 0, outcome: 'playing' }
  let next = 4 + state.taken - 2
  while (handValue(dealer) < 17) dealer.push(deck[next++]!)
  const dealerTotal = handValue(dealer)
  if (dealerTotal > 21 || playerTotal > dealerTotal) return { player, dealer, finished: true, payout: state.bet * 2, outcome: 'win' }
  if (playerTotal === dealerTotal) return { player, dealer, finished: true, payout: state.bet, outcome: 'push' }
  return { player, dealer, finished: true, payout: 0, outcome: 'lose' }
}

function signature(guildId: string, userId: string, state: BlackjackState, secret: string) {
  return createHmac('sha256', Buffer.from(secret, 'hex'))
    .update(`prism-blackjack-v1\0${guildId}\0${userId}\0${state.round}\0${state.bet}\0${state.taken}`).digest('base64url').slice(0, 16)
}

export function blackjackButtons(guildId: string, userId: string, state: BlackjackState, secret: string, thai: boolean)
  : { type: 1; components: { type: 2; style: 1 | 2; label: string; custom_id: string }[] }[] {
  const tag = signature(guildId, userId, state, secret)
  const id = (action: 'hit' | 'stand') => `${blackjackPrefix}${action}:${state.round}:${state.bet}:${state.taken}:${tag}`
  return [{ type: 1 as const, components: [
    { type: 2 as const, style: 1 as const, label: thai ? 'จั่ว' : 'Hit', custom_id: id('hit') },
    { type: 2 as const, style: 2 as const, label: thai ? 'อยู่' : 'Stand', custom_id: id('stand') },
  ] }]
}

/** Reads and checks a blackjack button. Only the member who started the round can press it. */
export function parseBlackjackButton(customId: string, guildId: string, userId: string, secret: string) {
  const match = /^prism:bj:(hit|stand):([1-9][0-9]{16,19}):([1-9][0-9]{0,6}):([2-9]|1[0-1]):([\w-]{16})$/.exec(customId)
  if (!match) return null
  const state = { round: match[2]!, bet: Number(match[3]), taken: Number(match[4]) }
  const expected = signature(guildId, userId, state, secret)
  if (!timingSafeEqual(Buffer.from(match[5]!), Buffer.from(expected))) return null
  return { action: match[1] as 'hit' | 'stand', state }
}

export function blackjackText(view: BlackjackView, bet: number, balance: number | null, thai: boolean, shards: (value: number) => string) {
  const hand = (cards: string[], hidden: boolean) => `${cards.join(' ')}${hidden ? ' 🂠' : ''} (${handValue(cards)})`
  const lines = [
    `${thai ? 'ไพ่คุณ' : 'Your hand'}: ${hand(view.player, false)}`,
    `${thai ? 'เจ้ามือ' : 'Dealer'}: ${hand(view.dealer, !view.finished)}`,
  ]
  const result = {
    playing: thai ? `เดิมพัน ${shards(bet)} · จั่วหรืออยู่?` : `Bet ${shards(bet)} · Hit or stand?`,
    natural: thai ? `แบล็กแจ็ก! ได้ **${shards(view.payout - bet)}**` : `Blackjack! You won **${shards(view.payout - bet)}**.`,
    win: thai ? `คุณชนะ **${shards(view.payout - bet)}**!` : `You won **${shards(view.payout - bet)}**!`,
    push: thai ? 'เสมอ คืนเงินเดิมพัน' : 'Push. Your bet is returned.',
    lose: thai ? `เจ้ามือชนะ คุณเสีย ${shards(bet)}` : `The dealer wins. You lost ${shards(bet)}.`,
    bust: thai ? `เกิน 21 คุณเสีย ${shards(bet)}` : `Bust! You lost ${shards(bet)}.`,
  }[view.outcome]
  lines.push(balance === null ? result : `${result} ${thai ? 'ยอดคงเหลือ' : 'Balance'}: ${shards(balance)}`)
  return lines.join('\n')
}

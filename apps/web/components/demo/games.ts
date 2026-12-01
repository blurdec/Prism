export type PlayingCard = { suit: number; rank: number };
export type Round = { id: string; deck: PlayingCard[]; player: PlayingCard[]; dealer: PlayingCard[]; result: string | null };

export const gameStake = 25;
export const gachaStake = 75;
export function buildDeck() {
  const deck = Array.from({ length: 52 }, (_, index) => ({ suit: Math.floor(index / 13), rank: index % 13 + 1 }));
  for (let remaining = deck.length - 1; remaining > 0; remaining--) {
    const other = Math.floor(Math.random() * (remaining + 1));
    [deck[remaining], deck[other]] = [deck[other]!, deck[remaining]!];
  }
  return deck;
}

export function handScore(hand: PlayingCard[]) {
  let score = hand.reduce((sum, card) => sum + Math.min(card.rank, 10), 0);
  if (hand.some((card) => card.rank === 1) && score <= 11) score += 10;
  return score;
}

export function cardRank(card: PlayingCard) {
  return ["", "A", "2", "3", "4", "5", "6", "7", "8", "9", "10", "J", "Q", "K"][card.rank];
}

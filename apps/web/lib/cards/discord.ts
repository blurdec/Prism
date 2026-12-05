import { cardPool, cardRarityLabel, rarityDetails, type CatalogCard, type Pack } from '../../components/cards/catalog'
import type { GuildCommand } from '../community/tools'

// /cards in Discord: draw a card from the public Prism catalog with Shards and keep it in prism.user_cards.
// Duplicates are kept as extra copies. Prices are fixed and shown on the Commands page.
export const cardPrices: Record<Pack, number> = { holo: 100, prism: 300 }

export const cardsCommand: GuildCommand = {
  name: 'cards',
  description: 'Draw Prism cards with Shards and see your collection',
  options: [
    { type: 1, name: 'draw', description: 'Draw one card (Holo 100 Shards, Prism 300 Shards)', options: [
      { type: 3, name: 'pack', description: 'Pack to open', required: true, choices: [
        { name: 'Holo pack · 100 Shards', value: 'holo' }, { name: 'Prism pack · 300 Shards', value: 'prism' },
      ] },
    ] },
    { type: 1, name: 'inventory', description: 'Show the cards you own in this server', options: [] },
  ],
}

export const isPack = (value: unknown): value is Pack => value === 'holo' || value === 'prism'

export const findCard = (id: string) => cardPool.find(card => card.id === id) ?? null

type Locale = 'th' | 'en'
const shards = (value: number) => `${value.toLocaleString('en')} Shard${value === 1 ? '' : 's'}`

export function drawText(locale: Locale, card: CatalogCard, copies: number, balance: number) {
  const name = locale === 'th' ? `${card.thai} (${card.name})` : card.name
  const rarity = cardRarityLabel(card.rarity, locale)
  return locale === 'th'
    ? `ได้การ์ด **${name}** · ${rarity} · ${card.id}\n${copies > 1 ? `ตอนนี้คุณมีใบนี้ ${copies} ใบ` : 'การ์ดใหม่ในคอลเลกชันของคุณ!'} · ยอดคงเหลือ: ${shards(balance)}`
    : `You drew **${name}** · ${rarity} · ${card.id}\n${copies > 1 ? `You now own ${copies} copies.` : 'New to your collection!'} · Balance: ${shards(balance)}`
}

export function inventoryText(locale: Locale, owned: { cardId: string; copies: number }[]) {
  const known = owned.flatMap(item => { const card = findCard(item.cardId); return card ? [{ card, copies: item.copies }] : [] })
    .sort((a, b) => Object.keys(rarityDetails).indexOf(b.card.rarity) - Object.keys(rarityDetails).indexOf(a.card.rarity) || a.card.id.localeCompare(b.card.id))
  if (!known.length) return locale === 'th' ? 'คุณยังไม่มีการ์ด ใช้ `/cards draw` เพื่อเปิดซอง' : 'You don’t own any cards yet. Use `/cards draw` to open a pack.'
  const lines = known.map(({ card, copies }) => `${card.id} · **${locale === 'th' ? card.thai : card.name}** · ${cardRarityLabel(card.rarity, locale)}${copies > 1 ? ` ×${copies}` : ''}`)
  const header = locale === 'th' ? `**คอลเลกชันของคุณ** · ${known.length}/${cardPool.length} แบบ` : `**Your collection** · ${known.length}/${cardPool.length} cards`
  return `${header}\n${lines.join('\n')}`
}

export const cardsCopy = {
  off: { th: 'ระบบ Shards ปิดอยู่ในเซิร์ฟเวอร์นี้ จึงเปิดซองการ์ดไม่ได้', en: 'Shards are turned off in this server, so cards cannot be drawn.' },
  pack: { th: 'เลือกซอง Holo หรือ Prism', en: 'Choose the Holo or Prism pack.' },
  failed: { th: 'Prism เปิดซองการ์ดไม่สำเร็จ ลองใหม่อีกครั้ง', en: 'Prism could not open the pack right now. Try again shortly.' },
  load: { th: 'Prism โหลดคอลเลกชันไม่สำเร็จ ลองใหม่อีกครั้ง', en: 'Prism could not load your collection right now.' },
  sub: { th: 'เลือกคำสั่งย่อยของ /cards', en: 'Choose a /cards subcommand.' },
} as const

export function notEnoughText(locale: Locale, price: number, balance: number) {
  return locale === 'th'
    ? `ต้องมี ${shards(price)} เพื่อเปิดซองนี้ ยอดคงเหลือ: ${shards(balance)}`
    : `You need ${shards(price)} to open this pack. Balance: ${shards(balance)}.`
}

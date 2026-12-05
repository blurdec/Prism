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
    { type: 1, name: 'trade', description: 'Offer one of your cards to a member, for a card, Shards or as a gift', options: [
      { type: 6, name: 'member', description: 'Who receives the offer', required: true },
      { type: 3, name: 'give', description: 'Card ID you give, e.g. N-001 (see /cards inventory)', required: true, min_length: 5, max_length: 5 },
      { type: 3, name: 'want', description: 'Card ID you want back (optional)', min_length: 5, max_length: 5 },
      { type: 4, name: 'shards', description: 'Shards the member pays you (optional)', min_value: 0, max_value: 1_000_000 },
    ] },
  ],
}

export const isPack = (value: unknown): value is Pack => value === 'holo' || value === 'prism'

export const findCard = (id: string) => cardPool.find(card => card.id === id.trim().toUpperCase()) ?? null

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

// ---------- Trading ----------

export const tradePrefix = 'prism:trade:'
export const tradeButtonId = (action: 'accept' | 'decline', tradeId: number) => `${tradePrefix}${action}:${tradeId}`
export function parseTradeButton(customId: string) {
  const match = /^prism:trade:(accept|decline):([1-9][0-9]{0,15})$/.exec(customId)
  return match ? { action: match[1] as 'accept' | 'decline', tradeId: Number(match[2]) } : null
}

type TradeView = { id: number; proposerId: string; targetId: string; giveCardId: string; wantCardId: string | null; shards: number; expiresAt: string }
const cardLine = (locale: Locale, id: string | null) => {
  const card = id ? findCard(id) : null
  if (!card) return locale === 'th' ? 'ไม่มี' : 'Nothing'
  return `**${locale === 'th' ? card.thai : card.name}** · ${cardRarityLabel(card.rarity, locale)} · ${card.id}`
}

export function tradeOfferMessage(locale: Locale, trade: TradeView) {
  const expires = `<t:${Math.floor(Date.parse(trade.expiresAt) / 1000)}:R>`
  const th = locale === 'th'
  const lines = [
    th ? `<@${trade.targetId}> · <@${trade.proposerId}> เสนอแลกการ์ดกับคุณ` : `<@${trade.targetId}> · <@${trade.proposerId}> offers you a card trade`,
    (th ? 'คุณได้รับ: ' : 'You get: ') + cardLine(locale, trade.giveCardId),
    (th ? 'คุณให้: ' : 'You give: ') + cardLine(locale, trade.wantCardId),
    ...(trade.shards > 0 ? [(th ? 'คุณจ่าย: ' : 'You pay: ') + shards(trade.shards)] : []),
    (th ? 'หมดอายุ ' : 'Expires ') + expires,
  ]
  return {
    content: lines.join('\n'),
    allowed_mentions: { users: [trade.targetId] },
    components: [{ type: 1, components: [
      { type: 2, style: 3, label: th ? 'ยอมรับ' : 'Accept', custom_id: tradeButtonId('accept', trade.id) },
      { type: 2, style: 4, label: th ? 'ปฏิเสธ / ยกเลิก' : 'Decline / cancel', custom_id: tradeButtonId('decline', trade.id) },
    ] }],
  }
}

export const tradeCopy = {
  member: { th: 'เลือกสมาชิกคนอื่นที่ไม่ใช่บอท', en: 'Choose another member who is not a bot.' },
  card: { th: 'ไม่พบรหัสการ์ดนี้ ดูรหัสได้จาก `/cards inventory`', en: 'That card ID does not exist. See IDs with `/cards inventory`.' },
  shards: { th: 'ใส่ Shards เป็นจำนวนเต็ม 0 ถึง 1,000,000', en: 'Shards must be a whole number from 0 to 1,000,000.' },
  notOwned: { th: 'คุณไม่มีการ์ดใบนี้', en: 'You don’t own that card.' },
  tooMany: { th: 'คุณมีข้อเสนอที่รออยู่ครบ 5 รายการแล้ว รอให้ตอบหรือยกเลิกก่อน', en: 'You already have 5 open offers. Wait for answers or cancel one first.' },
  post: { th: 'Prism ส่งข้อเสนอในช่องนี้ไม่ได้ ตรวจสิทธิ์ View Channel และ Send Messages ของบอท', en: 'Prism cannot post the offer here. Check that Prism can view this channel and send messages.' },
  failed: { th: 'Prism บันทึกข้อเสนอไม่สำเร็จ ลองใหม่อีกครั้ง', en: 'Prism could not save the offer. Try again shortly.' },
  missing: { th: 'ไม่พบข้อเสนอนี้แล้ว', en: 'This offer no longer exists.' },
  forbidden: { th: 'ข้อเสนอนี้ไม่ใช่ของคุณ เฉพาะผู้รับเท่านั้นที่กดยอมรับได้', en: 'This offer is not for you. Only the member it was sent to can accept.' },
  closed: { th: 'ข้อเสนอนี้ปิดไปแล้ว', en: 'This offer is already closed.' },
  expired: { th: 'ข้อเสนอนี้หมดอายุแล้ว', en: 'This offer has expired.' },
  giveGone: { th: 'ผู้เสนอไม่มีการ์ดใบนั้นแล้ว ข้อเสนอถูกยกเลิก', en: 'The proposer no longer owns that card, so the offer was cancelled.' },
  wantGone: { th: 'คุณไม่มีการ์ดที่ผู้เสนอขอ ข้อเสนอยังเปิดอยู่', en: 'You don’t own the card they asked for. The offer stays open.' },
  off: { th: 'ระบบ Shards ปิดอยู่ จึงแลกการ์ดไม่ได้', en: 'Shards are turned off in this server, so cards cannot be traded.' },
} as const

export function tradeSentText(locale: Locale, targetId: string) {
  return locale === 'th' ? `ส่งข้อเสนอให้ <@${targetId}> แล้ว ข้อเสนอหมดอายุใน 24 ชั่วโมง` : `Offer sent to <@${targetId}>. It expires in 24 hours.`
}

export function tradeOutcomeText(locale: Locale, status: 'accepted' | 'declined' | 'cancelled' | 'expired', userId: string) {
  const th = locale === 'th'
  if (status === 'accepted') return th ? `✅ <@${userId}> ยอมรับข้อเสนอแล้ว การ์ดย้ายเรียบร้อย` : `✅ <@${userId}> accepted. The cards have moved.`
  if (status === 'declined') return th ? `❌ <@${userId}> ปฏิเสธข้อเสนอ` : `❌ <@${userId}> declined.`
  if (status === 'cancelled') return th ? `↩️ ข้อเสนอถูกยกเลิก` : `↩️ The offer was cancelled.`
  return th ? '⌛ ข้อเสนอหมดอายุ' : '⌛ The offer expired.'
}

export function tradeInsufficientText(locale: Locale, price: number, balance: number) {
  return locale === 'th' ? `ต้องมี ${shards(price)} เพื่อยอมรับข้อเสนอนี้ ยอดคงเหลือ: ${shards(balance)}` : `You need ${shards(price)} to accept. Balance: ${shards(balance)}.`
}

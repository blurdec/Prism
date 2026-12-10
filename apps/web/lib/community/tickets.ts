import { createHmac, timingSafeEqual } from 'node:crypto'
import { permissionBits as p } from '../discord/permissions'
import { isSnowflake } from '../../types/discord'
import { buttonEmoji, isRecord, type TicketProduct, type TicketSettings } from './settings'

export const ticketOpenId = 'prism:ticket:open'
export const ticketOrderId = 'prism:ticket:order'
export const componentsV2 = 1 << 15
const memberAccess = p.VIEW_CHANNEL | p.SEND_MESSAGES | p.READ_MESSAGE_HISTORY | p.ATTACH_FILES | p.EMBED_LINKS
const botAccess = memberAccess | p.MANAGE_CHANNELS | p.MANAGE_MESSAGES
export const ticketGuestPermissions = memberAccess.toString()

// What Prism needs in the guild to run the ticket lifecycle. Manage Roles lets it write channel overwrites.
export const ticketBotPermissions = p.VIEW_CHANNEL | p.SEND_MESSAGES | p.READ_MESSAGE_HISTORY | p.MANAGE_CHANNELS | p.MANAGE_ROLES

export type TicketStatus = 'open' | 'claimed' | 'closed'
export type TicketAction = 'claim' | 'close' | 'reopen'

export const ticketCommand = {
  name: 'ticket', description: 'Open or manage a support ticket',
  options: [
    { type: 1, name: 'open', description: 'Open a private ticket with the staff team' },
    { type: 1, name: 'claim', description: 'Claim the ticket in this channel (staff only)' },
    { type: 1, name: 'close', description: 'Close the ticket in this channel' },
    { type: 1, name: 'transcript', description: 'Open the saved transcript for a closed ticket (staff only)', options: [
      { type: 3, name: 'id', description: 'Ticket number from History if you are outside the ticket', max_length: 19 },
    ] },
    { type: 1, name: 'add', description: 'Give a member access to this ticket (staff only)', options: [
      { type: 6, name: 'user', description: 'Member to add to the ticket', required: true },
    ] },
    { type: 1, name: 'remove', description: 'Remove a guest’s direct ticket access (staff only)', options: [
      { type: 6, name: 'user', description: 'Guest to remove from the ticket', required: true },
    ] },
  ],
}

export function ticketActionId(action: TicketAction, ticketId: string) {
  return `prism:ticket:${action}:${ticketId}`
}

export function parseTicketCustomId(customId: string): { action: 'open' } | { action: 'order' } | { action: TicketAction; ticketId: string } | null {
  if (customId === ticketOpenId) return { action: 'open' }
  if (customId === ticketOrderId) return { action: 'order' }
  const match = /^prism:ticket:(claim|close|reopen):([1-9][0-9]{0,18})$/.exec(customId)
  return match ? { action: match[1] as TicketAction, ticketId: match[2]! } : null
}

export function ticketOverwrites(input: { guildId: string; botId: string; ownerId: string; staffRoleId: string; closed: boolean }) {
  const allow = ticketGuestPermissions
  return [
    { id: input.guildId, type: 0, allow: '0', deny: p.VIEW_CHANNEL.toString() },
    { id: input.staffRoleId, type: 0, allow, deny: '0' },
    { id: input.botId, type: 1, allow: botAccess.toString(), deny: '0' },
    input.closed
      ? { id: input.ownerId, type: 1, allow: '0', deny: p.VIEW_CHANNEL.toString() }
      : { id: input.ownerId, type: 1, allow, deny: '0' },
  ]
}

export function ticketChannelName(ownerName: string, ticketId: string, closed = false) {
  const slug = ownerName.normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 20)
  return `${closed ? 'closed' : 'ticket'}-${slug || 'member'}-${ticketId}`.slice(0, 100)
}

const textDisplay = (content: string) => ({ type: 10, content })
const button = (label: string, customId: string, style: number, disabled = false) =>
  ({ type: 2, style, label, custom_id: customId, disabled })

// Components V2 panel members press to open a ticket.
/** Select options for the product menu. The value is the product's position, checked again when it is picked. */
export function productOptions(products: TicketProduct[]) {
  return products.map((product, index) => ({
    label: product.name, value: String(index),
    ...((product.price || product.description) && { description: [product.price, product.description].filter(Boolean).join(' · ').slice(0, 100) }),
  }))
}

/** The product a member picked, by position, as long as it still exists. */
export function pickedProduct(products: TicketProduct[], values: unknown) {
  if (!Array.isArray(values) || values.length !== 1 || typeof values[0] !== 'string' || !/^\d{1,2}$/.test(values[0])) return null
  return products[Number(values[0])] ?? null
}

export function orderPayload(ownerId: string, product: TicketProduct) {
  return {
    flags: componentsV2,
    allowed_mentions: { parse: [] },
    components: [{ type: 17, accent_color: 0xf9a8d4, components: [
      textDisplay(`### 📦 คำสั่งซื้อ\n**${product.name}**${product.price ? `\nราคา: ${product.price}` : ''}${product.description ? `\n${product.description}` : ''}\n-# สั่งโดย <@${ownerId}> · Order details`),
    ] }],
  }
}

export function panelPayload(settings: Pick<TicketSettings, 'title' | 'message' | 'buttonLabel'> & Partial<Pick<TicketSettings, 'panelColor' | 'panelImage' | 'panelThumbnail' | 'buttonEmoji' | 'products'>>) {
  const text = textDisplay(`## ${settings.title}\n${settings.message}`)
  const emoji = buttonEmoji(settings.buttonEmoji ?? '')
  return {
    flags: componentsV2,
    allowed_mentions: { parse: [] },
    components: [{ type: 17, accent_color: Number.parseInt((settings.panelColor ?? '#67e8f9').slice(1), 16), components: [
      // A small picture beside the text (Section with a Thumbnail), then an optional banner (Media Gallery).
      settings.panelThumbnail ? { type: 9, components: [text], accessory: { type: 11, media: { url: settings.panelThumbnail } } } : text,
      ...(settings.panelImage ? [{ type: 12, items: [{ media: { url: settings.panelImage } }] }] : []),
      ...(settings.products?.length ? [{ type: 1, components: [{ type: 3, custom_id: ticketOrderId, placeholder: '🛒 เลือกสินค้าที่ต้องการสั่ง', min_values: 1, max_values: 1, options: productOptions(settings.products) }] }] : []),
      { type: 1, components: [{ ...button(settings.buttonLabel, ticketOpenId, 1), ...(emoji ? { emoji } : {}) }] },
    ] }],
  }
}

export function ticketWelcomePayload(input: { ticketId: string; ownerId: string; staffRoleId: string; status: TicketStatus; claimedBy: string | null }) {
  const state = input.status === 'closed' ? 'Closed.' : input.claimedBy ? `Claimed by <@${input.claimedBy}>.` : 'Waiting for a staff member to claim it.'
  return {
    flags: componentsV2,
    allowed_mentions: { users: [input.ownerId], roles: input.status === 'open' && !input.claimedBy ? [input.staffRoleId] : [] },
    components: [{ type: 17, accent_color: input.status === 'closed' ? 0x64748b : 0x67e8f9, components: [
      textDisplay(`### Ticket #${input.ticketId}\n<@${input.ownerId}>, tell us what you need help with. <@&${input.staffRoleId}> will reply here.\n-# ${state}`),
      { type: 1, components: [
        button(input.claimedBy ? 'Claimed' : 'Claim', ticketActionId('claim', input.ticketId), 2, input.status !== 'open' || !!input.claimedBy),
        input.status === 'closed'
          ? button('Reopen', ticketActionId('reopen', input.ticketId), 1)
          : button('Close', ticketActionId('close', input.ticketId), 4),
      ] },
    ] }],
  }
}

export function ticketLogPayload(input: { ticketId: string; ownerId: string; closedBy: string; transcript: boolean; dashboardUrl: string; nonce: string }) {
  const transcript = input.transcript ? `Transcript saved. [Open the dashboard](${input.dashboardUrl}) to view it.` : 'No transcript was saved.'
  return {
    flags: componentsV2, nonce: input.nonce, enforce_nonce: true, allowed_mentions: { parse: [] },
    components: [{ type: 17, components: [textDisplay(`**Ticket #${input.ticketId} closed** · opened by <@${input.ownerId}>, closed by <@${input.closedBy}>\n${transcript}`)] }],
  }
}

// ---------- Transcript v2 ----------

export type TranscriptMessage = {
  id: string; authorId: string; author: string; bot: boolean; at: string; edited: boolean
  content: string; embeds: { title: string | null; description: string | null }[]; components: string[]; attachments: { name: string; size: number }[]
}
export type Transcript = {
  version: 2; ticketId: string; guildId: string; channelName: string; ownerId: string; closedBy: string; openedAt: string; closedAt: string
  messages: TranscriptMessage[]; truncated: boolean
}

export const transcriptMessageLimit = 1000
const clip = (value: unknown, max: number) => typeof value === 'string' ? value.slice(0, max) : ''

// Text from Components V2 (text displays, section texts and container contents), depth-first.
export function componentText(components: unknown, depth = 0): string[] {
  if (!Array.isArray(components) || depth > 4) return []
  return components.flatMap(component => {
    if (!isRecord(component)) return []
    const own = component.type === 10 && typeof component.content === 'string' ? [clip(component.content, 4000)] : []
    const nested = [component.components, isRecord(component.accessory) ? [component.accessory] : undefined]
    return [...own, ...nested.flatMap(child => componentText(child, depth + 1))]
  })
}

export function transcriptMessage(value: unknown): TranscriptMessage | null {
  if (!isRecord(value) || !isSnowflake(value.id) || !isRecord(value.author) || typeof value.timestamp !== 'string') return null
  const author = value.author
  if (!isSnowflake(author.id)) return null
  return {
    id: value.id, authorId: author.id,
    author: clip(author.global_name ?? author.username, 100) || 'Unknown',
    bot: author.bot === true, at: value.timestamp, edited: typeof value.edited_timestamp === 'string',
    content: clip(value.content, 4000),
    embeds: (Array.isArray(value.embeds) ? value.embeds : []).filter(isRecord).slice(0, 10)
      .map(embed => ({ title: clip(embed.title, 256) || null, description: clip(embed.description, 4096) || null })),
    components: componentText(value.components),
    // Attachment URLs are signed Discord CDN links; keep only the name and size.
    attachments: (Array.isArray(value.attachments) ? value.attachments : []).filter(isRecord).slice(0, 10)
      .map(file => ({ name: clip(file.filename, 200) || 'file', size: typeof file.size === 'number' ? file.size : 0 })),
  }
}

export function buildTranscript(meta: Omit<Transcript, 'version' | 'messages' | 'truncated'>, pages: unknown[][], truncated: boolean): Transcript {
  const messages = pages.flat().map(transcriptMessage).filter((item): item is TranscriptMessage => item !== null)
    .sort((a, b) => (BigInt(a.id) < BigInt(b.id) ? -1 : 1)).slice(-transcriptMessageLimit)
  return { version: 2, ...meta, messages, truncated }
}

export function parseTranscript(value: unknown): Transcript | null {
  return isRecord(value) && value.version === 2 && Array.isArray(value.messages) && typeof value.ticketId === 'string' ? value as Transcript : null
}

// ---------- Short-lived transcript links ----------

export const transcriptLinkSeconds = 60

export function isTicketId(value: unknown): value is string {
  return typeof value === 'string' && /^[1-9][0-9]{0,18}$/.test(value) && BigInt(value) <= 9223372036854775807n
}

function linkSignature(secret: string, guildId: string, ticketId: string, viewerId: string, expires: number) {
  return createHmac('sha256', Buffer.from(secret, 'hex')).update(`prism-transcript-v3\0${guildId}\0${ticketId}\0${viewerId}\0${expires}`).digest('base64url')
}

export function signTranscriptLink(origin: string, secret: string, guildId: string, ticketId: string, viewerId: string, now = Date.now()) {
  const expires = Math.floor(now / 1000) + transcriptLinkSeconds
  const url = new URL(`/api/transcripts/${ticketId}`, origin)
  url.searchParams.set('guild', guildId)
  url.searchParams.set('viewer', viewerId)
  url.searchParams.set('expires', String(expires))
  url.searchParams.set('signature', linkSignature(secret, guildId, ticketId, viewerId, expires))
  return { url: url.toString(), expiresAt: new Date(expires * 1000).toISOString() }
}

export function verifyTranscriptLink(secret: string, ticketId: string, params: URLSearchParams, now = Date.now()) {
  const guildId = params.get('guild')
  const viewerId = params.get('viewer')
  const expires = Number(params.get('expires'))
  const signature = params.get('signature') ?? ''
  if (!isSnowflake(guildId) || !isSnowflake(viewerId) || !isTicketId(ticketId) || !Number.isSafeInteger(expires)
    || expires < now / 1000 || expires > now / 1000 + transcriptLinkSeconds + 5 || !/^[\w-]{43}$/.test(signature)) return null
  const expected = linkSignature(secret, guildId, ticketId, viewerId, expires)
  return timingSafeEqual(Buffer.from(signature), Buffer.from(expected)) ? { guildId, ticketId, viewerId } : null
}

// Ticket button replies in Thai (the default) or English. The runtime writes English; this maps each reply.
const ticketThai: Record<string, string> = {
  'Bots cannot use tickets.': 'บอทใช้ทิกเก็ตไม่ได้',
  'Use this command inside a ticket channel.': 'ใช้คำสั่งนี้ในห้องทิกเก็ต',
  'Choose /ticket open, claim, close, transcript, add or remove.': 'เลือก /ticket open, claim, close, transcript, add หรือ remove',
  'Only the staff team can manage ticket guests or request transcripts.': 'เฉพาะทีมดูแลเท่านั้นที่จัดการผู้เข้าร่วมทิกเก็ตหรือขอประวัติได้',
  'Enter a valid ticket number from History.': 'ใส่หมายเลขทิกเก็ตที่ถูกต้องจากหน้าประวัติ',
  'This ticket has no saved transcript.': 'ทิกเก็ตนี้ไม่มีบทสนทนาที่บันทึกไว้',
  'Choose a server member.': 'เลือกสมาชิกในเซิร์ฟเวอร์',
  'Access for the ticket opener and Prism is managed by the ticket.': 'สิทธิ์ของผู้เปิดทิกเก็ตและ Prism จัดการโดยระบบทิกเก็ต',
  'Prism could not confirm the ticket channel.': 'Prism ยืนยันห้องทิกเก็ตไม่ได้',
  'This member has a custom channel permission. Manage it in Discord.': 'สมาชิกนี้มีสิทธิ์ห้องที่ตั้งเอง จัดการได้ใน Discord',
  'This member is not in the server.': 'สมาชิกนี้ไม่อยู่ในเซิร์ฟเวอร์',
  'Prism could not confirm the server member. Try again shortly.': 'Prism ยืนยันสมาชิกเซิร์ฟเวอร์ไม่ได้ ลองอีกครั้งในอีกสักครู่',
  'This member has no direct ticket access.': 'สมาชิกนี้ไม่มีสิทธิ์เข้าทิกเก็ตโดยตรง',
  'This member already has direct ticket access.': 'สมาชิกนี้มีสิทธิ์เข้าทิกเก็ตโดยตรงอยู่แล้ว',
  'Discord did not let Prism change ticket access. Check Manage Roles in this channel.': 'Discord ไม่อนุญาตให้ Prism เปลี่ยนสิทธิ์ ตรวจ Manage Roles ในห้องนี้',
  'Prism could not confirm whether the access change was kept. Check channel permissions in Discord.': 'Prism ยืนยันผลการเปลี่ยนสิทธิ์ไม่ได้ ตรวจสิทธิ์ห้องใน Discord',
  'Added direct access to this ticket.': 'เพิ่มสิทธิ์เข้าทิกเก็ตนี้โดยตรงแล้ว',
  'Removed direct access to this ticket. Role permissions still apply.': 'ลบสิทธิ์เข้าทิกเก็ตนี้โดยตรงแล้ว สิทธิ์จากยศยังมีผล',
  'Discord did not let Prism create the ticket channel. Check Prism’s permissions in the ticket category.': 'Discord ไม่ให้ Prism สร้างห้องทิกเก็ต ตรวจสิทธิ์ของ Prism ในหมวดหมู่ทิกเก็ต',
  'Only the member who opened this ticket or the staff team can close it.': 'ปิดได้เฉพาะคนที่เปิดทิกเก็ตนี้หรือทีมดูแล',
  'Only the staff team can reopen tickets.': 'เปิดทิกเก็ตใหม่ได้เฉพาะทีมดูแล',
  'This ticket cannot be reopened. It is already open, or its owner has another open ticket.': 'เปิดทิกเก็ตนี้ใหม่ไม่ได้ เพราะเปิดอยู่แล้ว หรือเจ้าของมีทิกเก็ตอื่นที่เปิดอยู่',
  'Discord did not let Prism reopen the channel. Check Prism’s Manage Channels and Manage Roles permissions.': 'Discord ไม่ให้ Prism เปิดห้องอีกครั้ง ตรวจสิทธิ์ Manage Channels และ Manage Roles ของ Prism',
  'Ticket reopened. The member can see the channel again.': 'เปิดทิกเก็ตใหม่แล้ว สมาชิกเห็นห้องนี้อีกครั้ง',
  'Only the staff team can claim tickets.': 'รับเรื่องได้เฉพาะทีมดูแล',
  'Prism could not load the ticket settings. Try again shortly.': 'Prism โหลดการตั้งค่าทิกเก็ตไม่สำเร็จ ลองใหม่อีกครั้ง',
  'Prism could not open a ticket right now. Try again shortly.': 'Prism เปิดทิกเก็ตไม่สำเร็จตอนนี้ ลองใหม่อีกครั้ง',
  'Prism could not read this server. Try again shortly.': 'Prism อ่านข้อมูลเซิร์ฟเวอร์ไม่สำเร็จ ลองใหม่อีกครั้ง',
  'Prism needs View Channels, Send Messages, Read Message History, Manage Channels and Manage Roles to open tickets.':
    'Prism ต้องมีสิทธิ์ View Channels, Send Messages, Read Message History, Manage Channels และ Manage Roles เพื่อเปิดทิกเก็ต',
  'The staff role for tickets no longer exists. Ask a server manager to update the ticket settings.': 'ยศทีมดูแลของทิกเก็ตถูกลบไปแล้ว ให้ผู้จัดการเซิร์ฟเวอร์แก้การตั้งค่าทิกเก็ต',
  'The ticket category no longer exists. Ask a server manager to update the ticket settings.': 'หมวดหมู่ทิกเก็ตถูกลบไปแล้ว ให้ผู้จัดการเซิร์ฟเวอร์แก้การตั้งค่าทิกเก็ต',
  'This button is no longer available.': 'ปุ่มนี้ใช้ไม่ได้แล้ว',
  'This ticket could not be found.': 'ไม่พบทิกเก็ตนี้',
  'This ticket is already closed.': 'ทิกเก็ตนี้ปิดไปแล้ว',
  'Ticket closed, but Prism could not save the transcript. The channel was kept for the staff team.': 'ปิดทิกเก็ตแล้ว แต่ Prism บันทึกประวัติไม่สำเร็จ จึงเก็บห้องไว้ให้ทีมดูแล',
  'Ticket closed, but Prism could not make the channel private. Check the channel’s permissions in Discord.': 'ปิดทิกเก็ตแล้ว แต่ Prism ตั้งห้องเป็นส่วนตัวไม่ได้ ตรวจสิทธิ์ห้องใน Discord',
  'Tickets are not set up in this server yet.': 'เซิร์ฟเวอร์นี้ยังไม่ได้ตั้งค่าทิกเก็ต',
  'You claimed this ticket.': 'คุณรับเรื่องทิกเก็ตนี้แล้ว',
  'Your ticket is being opened. Try again in a moment.': 'กำลังเปิดทิกเก็ตของคุณ ลองอีกครั้งในอีกสักครู่',
  'Someone already claimed this ticket.': 'มีคนรับเรื่องทิกเก็ตนี้ไปแล้ว',
  'Ticket closed and the transcript was saved.': 'ปิดทิกเก็ตและบันทึกประวัติแล้ว',
  'Ticket closed. The channel is now visible only to the staff team.': 'ปิดทิกเก็ตแล้ว ตอนนี้ห้องนี้เห็นได้เฉพาะทีมดูแล',
  'Prism could not finish that action. Try again shortly.': 'Prism ทำรายการนี้ไม่สำเร็จ ลองใหม่อีกครั้ง',
}

export function ticketReply(locale: 'th' | 'en', english: string) {
  if (locale === 'en') return english
  const open = /^Your ticket is open: (<#\d{17,20}>)$/.exec(english)
  if (open) return `เปิดทิกเก็ตแล้ว: ${open[1]}`
  const existing = /^You already have an open ticket: (<#\d{17,20}>)$/.exec(english)
  if (existing) return `คุณมีทิกเก็ตที่เปิดอยู่แล้ว: ${existing[1]}`
  const transcript = /^\[Open saved transcript\]\((https?:\/\/[^)]+)\)/.exec(english)
  if (transcript) return `[เปิดบทสนทนาที่บันทึกไว้](${transcript[1]}) · ลิงก์หมดอายุใน 60 วินาที ใช้บัญชี Discord เดียวกับที่เรียกคำสั่ง`
  return ticketThai[english] ?? english
}

// ---------- Rating ----------
// After a ticket closes, its owner gets a DM with 1–5 buttons. The custom_id is signed so a button can only rate the
// ticket it was sent for; the server still checks that the presser owns that ticket and that it is closed.
const ratePrefix = 'prism:ticket:rate:'

function rateSignature(guildId: string, ticketId: string, ownerId: string, secret: string) {
  return createHmac('sha256', Buffer.from(secret, 'hex')).update(`prism-ticket-rate-v1\0${guildId}\0${ticketId}\0${ownerId}`).digest('base64url').slice(0, 16)
}

export function ticketRatingPayload(input: { guildId: string; guildName: string; ticketId: string; ownerId: string; secret: string; nonce: string }) {
  const tag = rateSignature(input.guildId, input.ticketId, input.ownerId, input.secret)
  return {
    nonce: input.nonce, enforce_nonce: true, allowed_mentions: { parse: [] },
    content: `Your ticket #${input.ticketId} in ${input.guildName.slice(0, 100)} was closed. How did the staff team do?`,
    components: [{ type: 1, components: [1, 2, 3, 4, 5].map(score => ({
      type: 2, style: 2, label: '★'.repeat(score), custom_id: `${ratePrefix}${input.guildId}:${input.ticketId}:${score}:${tag}`,
    })) }],
  }
}

export function parseTicketRating(customId: string, userId: string, secret: string) {
  const match = /^prism:ticket:rate:([1-9][0-9]{16,19}):([1-9][0-9]{0,18}):([1-5]):([\w-]{16})$/.exec(customId)
  if (!match || !isSnowflake(userId)) return null
  const [, guildId, ticketId, score, tag] = match
  const expected = rateSignature(guildId!, ticketId!, userId, secret)
  return timingSafeEqual(Buffer.from(tag!), Buffer.from(expected)) ? { guildId: guildId!, ticketId: ticketId!, score: Number(score) } : null
}

export const isTicketRating = (customId: string) => customId.startsWith(ratePrefix)

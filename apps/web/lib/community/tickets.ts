import { createHmac, timingSafeEqual } from 'node:crypto'
import { permissionBits as p } from '../discord/permissions'
import { isSnowflake } from '../../types/discord'
import { isRecord, type TicketSettings } from './settings'

export const ticketOpenId = 'prism:ticket:open'
export const componentsV2 = 1 << 15
const memberAccess = p.VIEW_CHANNEL | p.SEND_MESSAGES | p.READ_MESSAGE_HISTORY | p.ATTACH_FILES | p.EMBED_LINKS
const botAccess = memberAccess | p.MANAGE_CHANNELS | p.MANAGE_MESSAGES

// What Prism needs in the guild to run the ticket lifecycle. Manage Roles lets it write channel overwrites.
export const ticketBotPermissions = p.VIEW_CHANNEL | p.SEND_MESSAGES | p.READ_MESSAGE_HISTORY | p.MANAGE_CHANNELS | p.MANAGE_ROLES

export type TicketStatus = 'open' | 'claimed' | 'closed'
export type TicketAction = 'claim' | 'close'

export function ticketActionId(action: TicketAction, ticketId: string) {
  return `prism:ticket:${action}:${ticketId}`
}

export function parseTicketCustomId(customId: string): { action: 'open' } | { action: TicketAction; ticketId: string } | null {
  if (customId === ticketOpenId) return { action: 'open' }
  const match = /^prism:ticket:(claim|close):([1-9][0-9]{0,18})$/.exec(customId)
  return match ? { action: match[1] as TicketAction, ticketId: match[2]! } : null
}

export function ticketOverwrites(input: { guildId: string; botId: string; ownerId: string; staffRoleId: string; closed: boolean }) {
  const allow = memberAccess.toString()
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
export function panelPayload(settings: Pick<TicketSettings, 'title' | 'message' | 'buttonLabel'>) {
  return {
    flags: componentsV2,
    allowed_mentions: { parse: [] },
    components: [{ type: 17, accent_color: 0x67e8f9, components: [
      textDisplay(`## ${settings.title}\n${settings.message}`),
      { type: 1, components: [button(settings.buttonLabel, ticketOpenId, 1)] },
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
        button('Close', ticketActionId('close', input.ticketId), 4, input.status === 'closed'),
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

function linkSignature(secret: string, guildId: string, ticketId: string, expires: number) {
  return createHmac('sha256', Buffer.from(secret, 'hex')).update(`prism-transcript-v2\0${guildId}\0${ticketId}\0${expires}`).digest('base64url')
}

export function signTranscriptLink(origin: string, secret: string, guildId: string, ticketId: string, now = Date.now()) {
  const expires = Math.floor(now / 1000) + transcriptLinkSeconds
  const url = new URL(`/api/transcripts/${ticketId}`, origin)
  url.searchParams.set('guild', guildId)
  url.searchParams.set('expires', String(expires))
  url.searchParams.set('signature', linkSignature(secret, guildId, ticketId, expires))
  return { url: url.toString(), expiresAt: new Date(expires * 1000).toISOString() }
}

export function verifyTranscriptLink(secret: string, ticketId: string, params: URLSearchParams, now = Date.now()) {
  const guildId = params.get('guild')
  const expires = Number(params.get('expires'))
  const signature = params.get('signature') ?? ''
  if (!isSnowflake(guildId) || !/^[1-9][0-9]{0,18}$/.test(ticketId) || !Number.isSafeInteger(expires)
    || expires < now / 1000 || expires > now / 1000 + transcriptLinkSeconds + 5 || !/^[\w-]{43}$/.test(signature)) return null
  const expected = linkSignature(secret, guildId, ticketId, expires)
  return timingSafeEqual(Buffer.from(signature), Buffer.from(expected)) ? { guildId, ticketId } : null
}

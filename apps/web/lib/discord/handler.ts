import { createPublicKey, verify } from 'node:crypto'
import { cardOdds, drawCard, rarityDetails } from '../../components/cards/catalog'
import { communityCommands } from './community-commands'
import { isSnowflake, type Interaction, type InteractionTarget, type MessageBody } from '../../types/discord'

const MAX_BODY = 256 * 1024
const PUBLIC_KEY_PREFIX = Buffer.from('302a300506032b6570032100', 'hex')
const REFRESH_ID = 'neon:status:refresh'
const OPEN_MODAL_ID = 'neon:status:open-modal'
const SUBMIT_MODAL_ID = 'neon:status:submit-modal'
const BASE_MESSAGE: MessageBody = {
  content: 'Prism รับ Interaction และส่งคำตอบผ่าน Discord API สำเร็จ',
  allowed_mentions: { parse: [] },
  components: [{ type: 1, components: [
    { type: 2, style: 2, label: 'ตรวจอีกครั้ง', custom_id: REFRESH_ID },
    { type: 2, style: 2, label: 'ตรวจ Modal', custom_id: OPEN_MODAL_ID },
  ] }],
}

type Options = {
  publicKeyHex: string | undefined
  applicationId: string | undefined
  schedule: (job: () => Promise<void>) => void
  edit: (target: InteractionTarget, body: MessageBody) => Promise<void>
  now?: () => number
}

function json(value: unknown, status = 200) {
  return Response.json(value, { status, headers: { 'Cache-Control': 'no-store' } })
}

async function readBody(request: Request): Promise<Buffer | null> {
  const length = request.headers.get('content-length')
  if (length !== null && Number(length) > MAX_BODY) return null
  if (!request.body) return Buffer.alloc(0)
  const reader = request.body.getReader()
  try {
    const chunks: Uint8Array[] = []
    let size = 0
    while (true) {
      const { done, value } = await reader.read()
      if (done) return Buffer.concat(chunks, size)
      size += value.byteLength
      if (size > MAX_BODY) {
        void reader.cancel().catch(() => {})
        return null
      }
      chunks.push(value)
    }
  } finally {
    reader.releaseLock()
  }
}

function record(value: unknown): Record<string, unknown> | null {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
    ? value as Record<string, unknown>
    : null
}

function parseInteraction(value: unknown, applicationId: string, receivedAt: number): Interaction | null {
  const payload = record(value)
  if (!payload) return null
  if (payload.type === 1) return { type: 1 }
  if (!isSnowflake(payload.id) || typeof payload.token !== 'string'
    || !/^[a-zA-Z0-9_.-]{1,512}$/.test(payload.token) || payload.application_id !== applicationId) return null

  const target = { applicationId, token: payload.token, receivedAt }
  const data = record(payload.data)
  switch (payload.type) {
    case 2:
      return data && typeof data.name === 'string' && data.name.length > 0 && data.name.length <= 32
        && (data.type === 1 || data.type === 2 || data.type === 3 || data.type === 4)
        ? { type: 2, ...target, command: data.name, commandType: data.type } : null
    case 3:
      return data && typeof data.custom_id === 'string' && data.custom_id.length > 0 && data.custom_id.length <= 100
        && typeof data.component_type === 'number' && Number.isSafeInteger(data.component_type)
        ? { type: 3, ...target, customId: data.custom_id, componentType: data.component_type } : null
    case 4:
      return { type: 4, ...target }
    case 5:
      return data && typeof data.custom_id === 'string' && data.custom_id.length > 0 && data.custom_id.length <= 100
        && Array.isArray(data.components) ? { type: 5, ...target, customId: data.custom_id, components: data.components } : null
    default:
      return null
  }
}

function privateReply(content: string): Response {
  return json({ type: 4, data: { content, flags: 64, allowed_mentions: { parse: [] } } })
}

export async function handleInteraction(request: Request, options: Options): Promise<Response> {
  const signature = request.headers.get('x-signature-ed25519')
  const timestamp = request.headers.get('x-signature-timestamp')
  const receivedAt = (options.now ?? Date.now)()
  const age = receivedAt / 1000 - Number(timestamp)
  if (!signature || !/^[0-9a-f]{128}$/i.test(signature) || !timestamp || !/^\d{1,12}$/.test(timestamp)
    || age > 300 || age < -30) return json({ error: 'invalid_signature' }, 401)

  if (!options.publicKeyHex || !/^[0-9a-f]{64}$/i.test(options.publicKeyHex)
    || !isSnowflake(options.applicationId)) {
    console.error('Discord interaction environment is incomplete or malformed')
    return json({ error: 'service_unavailable' }, 503)
  }

  let body: Buffer | null
  try {
    body = await readBody(request)
  } catch {
    return json({ error: 'invalid_body' }, 400)
  }
  if (!body) return json({ error: 'payload_too_large' }, 413)
  const publicKey = createPublicKey({
    key: Buffer.concat([PUBLIC_KEY_PREFIX, Buffer.from(options.publicKeyHex, 'hex')]),
    format: 'der', type: 'spki',
  })
  if (!verify(null, Buffer.concat([Buffer.from(timestamp, 'ascii'), body]), publicKey, Buffer.from(signature, 'hex'))) {
    return json({ error: 'invalid_signature' }, 401)
  }

  let payload: unknown
  try {
    payload = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(body))
  } catch {
    return json({ error: 'invalid_json' }, 400)
  }
  const suppliedApp = record(payload)?.application_id
  if (suppliedApp !== undefined && suppliedApp !== options.applicationId) {
    return json({ error: 'wrong_application' }, 401)
  }
  const interaction = parseInteraction(payload, options.applicationId, receivedAt)
  if (!interaction) return json({ error: 'invalid_interaction' }, 400)
  if (interaction.type === 1) return json({ type: 1 })
  if (interaction.type === 4) return json({ type: 8, data: { choices: [] } })

  if (interaction.type === 3 && interaction.componentType === 2 && interaction.customId === OPEN_MODAL_ID) {
    return json({ type: 9, data: {
      custom_id: SUBMIT_MODAL_ID,
      title: 'ทดสอบ Modal ของ Prism',
      components: [{ type: 18, label: 'พิมพ์ Prism เพื่อยืนยัน', component: {
        type: 4, custom_id: 'confirmation', style: 1, min_length: 5, max_length: 5, required: true,
      } }],
    } })
  }
  if (interaction.type === 5 && interaction.customId === SUBMIT_MODAL_ID) {
    const label = record(interaction.components[0])
    const input = record(label?.component)
    const confirmed = interaction.components.length === 1 && label?.type === 18
      && input?.type === 4 && input.custom_id === 'confirmation' && typeof input.value === 'string' && ['prism', 'neon'].includes(input.value.toLowerCase())
    return privateReply(confirmed ? 'Prism ได้รับ Modal สำเร็จ' : 'กรุณาเปิด Modal อีกครั้งแล้วพิมพ์ Prism')
  }

  if (interaction.type === 2 && interaction.commandType === 1) {
    if (interaction.command === communityCommands.help.name) {
      return privateReply([
        '💎 **คู่มือ Prism**',
        `/${communityCommands.gacha.name} — ทดลองเปิดแพ็ก Holo ฟรี`,
        '/prism-status — ตรวจการตอบกลับของบอท (หากลงทะเบียนไว้)',
        'คู่มือคำสั่ง <https://prism-bot-community.vercel.app/commands>',
      ].join('\n'))
    }
    if (interaction.command === communityCommands.gacha.name) {
      const card = drawCard('holo')
      const odds = new Intl.NumberFormat('th-TH', { maximumFractionDigits: 2 }).format(cardOdds(card, 'holo'))
      return privateReply([
        '✨ **เปิดแพ็ก Holo · โหมดทดลอง**',
        `**${card.name}** · ${card.thai}`,
        `ระดับ **${rarityDetails[card.rarity].label}** · โอกาสได้การ์ดใบนี้ ${odds}%`,
        card.description,
        'เปิดฟรี ผลสุ่มจะไม่ถูกบันทึกลงคลัง',
        'คลังการ์ดและอัตราสุ่ม <https://prism-bot-community.vercel.app/cards>',
      ].join('\n'))
    }
  }

  const statusCommand = interaction.type === 2 && interaction.commandType === 1 && ['prism-status', 'neon-status'].includes(interaction.command)
  const refreshButton = interaction.type === 3 && interaction.componentType === 2 && interaction.customId === REFRESH_ID
  if (!statusCommand && !refreshButton) {
    return privateReply('Prism ยังไม่รองรับคำสั่งหรือการดำเนินการนี้')
  }

  options.schedule(async () => {
    try {
      await options.edit(interaction, BASE_MESSAGE)
    } catch (error) {
      // Log only the failure class. Discord tokens appear in the request URL.
      console.error('Discord original response edit failed', error instanceof Error ? error.name : 'UnknownError')
    }
  })
  return refreshButton ? json({ type: 6 }) : json({ type: 5, data: { flags: 64 } })
}

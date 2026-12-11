import { createPublicKey, verify } from 'node:crypto'
import { chamberModal, chamberPanelPrefix, parseChamberAction } from '@/lib/community/chamber-panel'
import { verifyWhyId } from './verify'
import { isSnowflake, type Interaction, type InteractionTarget, type MessageBody } from '../../types/discord'
import { type Locale } from '../i18n'
import { suggestionPrefix, type suggestionModal } from '../community/suggestion-signing'
import { expandShortCommand } from './short-commands'
import { HELP_MENU_ID } from './help'
import { musicRequestId, musicRequestModal } from '../music/commands'
import { utilityReply } from './utility-commands'

const MAX_BODY = 256 * 1024
const PUBLIC_KEY_PREFIX = Buffer.from('302a300506032b6570032100', 'hex')
const REFRESH_ID = 'prism:status:refresh'
const OPEN_MODAL_ID = 'prism:status:open-modal'
const SUBMIT_MODAL_ID = 'prism:status:submit-modal'
const messages = {
  th: {
    status: 'Prism รับ Interaction และส่งคำตอบผ่าน Discord API สำเร็จ',
    refresh: 'ตรวจอีกครั้ง', open: 'ตรวจ Modal', title: 'ทดสอบ Modal ของ Prism',
    prompt: 'พิมพ์ Prism เพื่อยืนยัน', confirmed: 'Prism ได้รับ Modal สำเร็จ',
    invalid: 'กรุณาเปิด Modal อีกครั้งแล้วพิมพ์ Prism',
    unsupported: 'Prism ยังไม่รองรับคำสั่งหรือการดำเนินการนี้',
    help: 'คำสั่งของ Prism\n/help — แสดงรายการคำสั่ง\n/ping — ตรวจสอบว่าบอทออนไลน์และตอบสนอง\n/status — ตรวจสอบการเชื่อมต่อ Discord Interactions\n\nเพลง: /play, /queue, /skip, /pause, /resume, /stop, /shuffle, /clear, /remove, /volume, /join, /leave\nShards: /balance, /daily, /work, /pay, /leaderboard, /history, /coinflip, /dice, /slots, /blackjack, /cards\nเลเวล: /rank, /levels · ทิกเก็ต: /ticket · ห้องเสียง: /voice · อื่น ๆ: /profile, /remind\nดูแล: /warn, /warns, /timeout, /kick, /ban, /purge\n(คำสั่งจะขึ้นเมื่อเปิดระบบนั้นในแดชบอร์ด)',
    pong: 'Pong! Prism ออนไลน์และพร้อมตอบสนอง',
  },
  en: {
    status: 'Prism received the interaction and replied through the Discord API.',
    refresh: 'Check again', open: 'Test the form', title: 'Test the Prism form',
    prompt: 'Type Prism to confirm', confirmed: 'Prism received your form.',
    invalid: 'Open the form again and type Prism.',
    unsupported: 'Prism does not support this command or action yet.',
    help: 'Prism commands\n/help — Show the command list\n/ping — Check whether the bot is online and responding\n/status — Check the Discord interactions connection\n\nMusic: /play, /queue, /skip, /pause, /resume, /stop, /shuffle, /clear, /remove, /volume, /join, /leave\nShards: /balance, /daily, /work, /pay, /leaderboard, /history, /coinflip, /dice, /slots, /blackjack, /cards\nLevels: /rank, /levels · Tickets: /ticket · Voice rooms: /voice · More: /profile, /remind\nModeration: /warn, /warns, /timeout, /kick, /ban, /purge\n(Commands appear once their module is on in the dashboard.)',
    pong: 'Pong! Prism is online and responding.',
  },
} as const

function statusMessage(locale: Locale): MessageBody {
  const copy = messages[locale]
  return {
    content: copy.status, allowed_mentions: { parse: [] },
    components: [{ type: 1, components: [
      { type: 2, style: 2, label: copy.refresh, custom_id: REFRESH_ID },
      { type: 2, style: 2, label: copy.open, custom_id: OPEN_MODAL_ID },
    ] }],
  }
}

type Options = {
  publicKeyHex: string | undefined
  applicationId: string | undefined
  schedule: (job: () => Promise<void>) => void
  edit: (target: InteractionTarget, body: MessageBody) => Promise<void>
  changeRole?: (input: { customId: string; guildId: string; userId: string }) => Promise<'added' | 'removed' | 'verified' | 'unavailable'>
  /** The server's verification texts: the answer to "why verify" and the reply after verifying. */
  verificationText?: (guildId: string) => Promise<{ why: string; success: string } | null>
  changeMenu?: (input: { customId: string; guildId: string; userId: string; message: unknown; held: string[]; selected: string[] })
    => Promise<{ added: string[]; removed: string[]; failed: number } | 'unavailable'>
  // Wave 2: ticket and giveaway buttons, /rank and server custom commands. Payload is the verified interaction.
  community?: {
    // Music buttons may answer with queue buttons of their own.
    component: (customId: string, payload: Record<string, unknown>) => Promise<string | { content: string; components?: MessageBody['components']; embeds?: MessageBody['embeds'] }>
    command: (name: string, payload: Record<string, unknown>) => Promise<{ content: string; private: boolean; components?: MessageBody['components']; embeds?: MessageBody['embeds']; after?: () => Promise<void> } | null>
    // Wave 3: commands that use the database for longer (Shards, profiles, Chambers, reminders) reply privately after a deferral.
    deferred?: readonly string[]
    // Deferred commands whose answer everyone in the channel sees (Spectrum cards, server goals).
    publicDeferred?: readonly string[]
  }
  // Forms builder: the panel button reads the form from the database before answering with its modal.
  forms?: {
    open: (customId: string, payload: Record<string, unknown>) => Promise<string | Record<string, unknown>>
    finish: (customId: string, payload: Record<string, unknown>) => Promise<string>
  }
  // /help as an embed of this server's commands; `view` is a category from its menu (null for the overview).
  /** Called after every slash command in a server (scheduled, never delays the reply). */
  keepCommands?: (guildId: string) => Promise<void>
  help?: (payload: Record<string, unknown>, view: string | null, locale: Locale) => Promise<MessageBody>
  suggestions?: {
    open: (customId: string, payload: Record<string, unknown>) => ReturnType<typeof suggestionModal> | null
    finish: (customId: string, payload: Record<string, unknown>) => Promise<string>
  }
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

function publicReply(content: string): Response {
  return json({ type: 4, data: { content, allowed_mentions: { parse: [] } } })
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
    payload = expandShortCommand(JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(body)))
  } catch {
    return json({ error: 'invalid_json' }, 400)
  }
  const recordPayload = record(payload)
  const suppliedApp = recordPayload?.application_id
  if (suppliedApp !== undefined && suppliedApp !== options.applicationId) {
    return json({ error: 'wrong_application' }, 401)
  }
  const interaction = parseInteraction(payload, options.applicationId, receivedAt)
  if (!interaction) return json({ error: 'invalid_interaction' }, 400)
  if (interaction.type === 1) return json({ type: 1 })
  if (interaction.type === 4) return json({ type: 8, data: { choices: [] } })
  const selected = recordPayload?.locale
  const locale: Locale = typeof selected === 'string' && /^en(?:-[a-z]{2})?$/i.test(selected) ? 'en' : 'th'
  const copy = messages[locale]

  if (interaction.type === 2 && options.keepCommands && isSnowflake(recordPayload?.guild_id)) {
    const guildId = recordPayload.guild_id
    const keep = options.keepCommands
    options.schedule(() => keep(guildId).catch(() => {}))
  }
  if (interaction.type === 2 && interaction.commandType === 1) {
    if (interaction.command === 'ping') return publicReply(copy.pong)
    // Everyday commands answered from the interaction itself (no database, no setup).
    const utility = recordPayload && interaction.command !== 'serverinfo' ? utilityReply(interaction.command, recordPayload, locale) : null
    if (utility) {
      const { private: hidden, ...data } = utility
      return json({ type: 4, data: { ...data, ...(hidden ? { flags: 64 } : {}), allowed_mentions: { parse: [] } } })
    }
    if (interaction.command === 'help') {
      const help = options.help
      if (!help || !recordPayload) return privateReply(copy.help)
      options.schedule(async () => {
        const body = await help(recordPayload, null, locale).catch(() => null)
        await options.edit(interaction, body ?? { content: copy.help, allowed_mentions: { parse: [] } }).catch(() => {})
      })
      return json({ type: 5, data: { flags: 64 } })
    }
  }

  // The /help category menu redraws the same private message (deferred update).
  if (interaction.type === 3 && interaction.componentType === 3 && interaction.customId === HELP_MENU_ID) {
    const help = options.help
    const values = record(recordPayload?.data)?.values
    const view = Array.isArray(values) && typeof values[0] === 'string' && /^[a-z]{1,20}$/.test(values[0]) ? values[0] : null
    if (!help || !recordPayload) return privateReply(copy.help)
    options.schedule(async () => {
      const body = await help(recordPayload, view === 'home' ? null : view, locale).catch(() => null)
      if (body) await options.edit(interaction, body).catch(() => {})
    })
    return json({ type: 6 })
  }

  const builtIn = ['ping', 'help', 'prism-status']
  if (interaction.type === 2 && interaction.commandType === 1 && !builtIn.includes(interaction.command)) {
    const command = options.community?.command
    if (!command || !recordPayload) return privateReply(copy.unsupported)
    const publicDefer = options.community?.publicDeferred?.includes(interaction.command) ?? false
    if (publicDefer || options.community?.deferred?.includes(interaction.command)) {
      options.schedule(async () => {
        const reply = await command(interaction.command, recordPayload).catch(() => null)
        await options.edit(interaction, {
          content: reply?.content ?? 'Prism could not finish that command. Try again shortly.', allowed_mentions: { parse: [] },
          ...(reply?.components ? { components: reply.components } : {}),
          ...(reply?.embeds ? { embeds: reply.embeds } : {}),
        }).catch(() => {})
        if (reply?.after) await reply.after().catch(() => {})
      })
      return json(publicDefer ? { type: 5 } : { type: 5, data: { flags: 64 } })
    }
    // Discord allows three seconds for the first response.
    const reply = await Promise.race([
      command(interaction.command, recordPayload).catch(() => null),
      new Promise<null>(resolve => setTimeout(() => resolve(null), 2_200).unref?.()),
    ])
    if (!reply) return privateReply(copy.unsupported)
    if (reply.after) options.schedule(() => reply.after!().catch(() => {}))
    return reply.private ? privateReply(reply.content) : publicReply(reply.content)
  }

  if (((interaction.type === 3 && interaction.componentType === 2) || interaction.type === 5)
    && interaction.customId.startsWith(suggestionPrefix)) {
    const suggestions = options.suggestions
    if (!suggestions || !recordPayload) return privateReply(copy.unsupported)
    if (interaction.type === 3) {
      const modal = suggestions.open(interaction.customId, recordPayload)
      if (modal) return json({ type: 9, data: modal })
    }
    options.schedule(async () => {
      const content = await suggestions.finish(interaction.customId, recordPayload)
        .catch(() => 'Prism could not complete the suggestion request. Try again shortly.')
      await options.edit(interaction, { content, allowed_mentions: { parse: [] } }).catch(() => {})
    })
    return json({ type: 5, data: { flags: 64 } })
  }

  if (((interaction.type === 3 && interaction.componentType === 2) || interaction.type === 5) && interaction.customId.startsWith('prism:form:')) {
    const forms = options.forms
    if (!forms || !recordPayload) return privateReply(copy.unsupported)
    if (interaction.type === 3 && interaction.customId.startsWith('prism:form:open:')) {
      // The modal must be the first response, so it cannot be deferred: answer within Discord's three seconds.
      const modal = await Promise.race([
        forms.open(interaction.customId, recordPayload).catch(() => null),
        new Promise<null>(resolve => setTimeout(() => resolve(null), 2_200).unref?.()),
      ])
      if (modal && typeof modal === 'object') return json({ type: 9, data: modal })
      return privateReply(typeof modal === 'string' ? modal
        : locale === 'th' ? 'Prism โหลดฟอร์มไม่ทัน ลองกดอีกครั้ง' : 'Prism could not load the form in time. Press the button again.')
    }
    options.schedule(async () => {
      const content = await forms.finish(interaction.customId, recordPayload).catch(() => 'Prism could not finish that action. Try again shortly.')
      await options.edit(interaction, { content, allowed_mentions: { parse: [] } }).catch(() => {})
    })
    return json({ type: 5, data: { flags: 64 } })
  }

  // Blackjack buttons change the round's own message (deferred update) instead of answering with a new one.
  if (interaction.type === 3 && interaction.componentType === 2 && interaction.customId.startsWith('prism:bj:')) {
    const component = options.community?.component
    if (!component || !recordPayload) return privateReply(copy.unsupported)
    options.schedule(async () => {
      const reply = await component(interaction.customId, recordPayload).catch(() => 'Prism could not finish that action. Try again shortly.')
      const { content, components } = typeof reply === 'string' ? { content: reply, components: undefined } : reply
      await options.edit(interaction, { content, allowed_mentions: { parse: [] }, ...(components ? { components } : {}) }).catch(() => {})
    })
    return json({ type: 6 })
  }

  // The music room's "Request a song" button: a search box first, then its answer is played like /play.
  if (interaction.type === 3 && interaction.componentType === 2 && interaction.customId === musicRequestId) {
    return json({ type: 9, data: musicRequestModal(locale === 'th') })
  }
  if (interaction.type === 5 && interaction.customId === musicRequestId) {
    const component = options.community?.component
    if (!component || !recordPayload) return privateReply(copy.unsupported)
    options.schedule(async () => {
      const reply = await component(interaction.customId, recordPayload).catch(() => 'Prism could not finish that action. Try again shortly.')
      const { content, components, embeds } = typeof reply === 'string' ? { content: reply, components: undefined, embeds: undefined } : reply
      await options.edit(interaction, { content, allowed_mentions: { parse: [] }, ...(components ? { components } : {}), ...(embeds ? { embeds } : {}) }).catch(() => {})
    })
    return json({ type: 5, data: { flags: 64 } })
  }

  // Chamber control panel: rename and limit open a text box first; everything else answers privately.
  if ((interaction.type === 3 || interaction.type === 5) && interaction.customId.startsWith(chamberPanelPrefix)) {
    const action = parseChamberAction(interaction.customId)
    if (interaction.type === 3 && (action === 'rename' || action === 'limit')) return json({ type: 9, data: chamberModal(action) })
    const component = options.community?.component
    if (!component || !recordPayload || !action) return privateReply(copy.unsupported)
    options.schedule(async () => {
      const reply = await component(interaction.customId, recordPayload).catch(() => 'Prism could not finish that action. Try again shortly.')
      const content = typeof reply === 'string' ? reply : reply.content
      await options.edit(interaction, { content, allowed_mentions: { parse: [] } }).catch(() => {})
    })
    return json({ type: 5, data: { flags: 64 } })
  }

  if (interaction.type === 3 && (interaction.componentType === 2 || (interaction.componentType === 3 && interaction.customId === 'prism:ticket:order'))
    && ['prism:ticket:', 'prism:vroom:', 'prism:giveaway:', 'prism:music:', 'prism:trade:'].some(prefix => interaction.customId.startsWith(prefix))) {
    const component = options.community?.component
    if (!component || !recordPayload) return privateReply(copy.unsupported)
    options.schedule(async () => {
      const reply = await component(interaction.customId, recordPayload).catch(() => 'Prism could not finish that action. Try again shortly.')
      const { content, components, embeds } = typeof reply === 'string' ? { content: reply, components: undefined, embeds: undefined } : reply
      await options.edit(interaction, { content, allowed_mentions: { parse: [] }, ...(components ? { components } : {}), ...(embeds ? { embeds } : {}) }).catch(() => {})
    })
    return json({ type: 5, data: { flags: 64 } })
  }

  if (interaction.type === 3 && interaction.componentType === 2
    && interaction.customId === OPEN_MODAL_ID) {
    return json({ type: 9, data: {
      custom_id: SUBMIT_MODAL_ID,
      title: copy.title,
      components: [{ type: 18, label: copy.prompt, component: {
        type: 4, custom_id: 'confirmation', style: 1, min_length: 5, max_length: 5, required: true,
      } }],
    } })
  }
  if (interaction.type === 5 && interaction.customId === SUBMIT_MODAL_ID) {
    const label = record(interaction.components[0])
    const input = record(label?.component)
    const confirmed = interaction.components.length === 1 && label?.type === 18
      && input?.type === 4 && input.custom_id === 'confirmation'
      && typeof input.value === 'string' && input.value.toLowerCase() === 'prism'
    return privateReply(confirmed ? copy.confirmed : copy.invalid)
  }

  if (interaction.type === 3 && interaction.componentType === 2 && interaction.customId === verifyWhyId) {
    const guildId = recordPayload?.guild_id
    const fallback = locale === 'th' ? 'การยืนยันตัวตนช่วยกันบอทและสแปม ทำให้เซิร์ฟเวอร์ปลอดภัยสำหรับทุกคน' : 'Verification keeps bots and spam out so the server stays safe for everyone.'
    if (!isSnowflake(guildId)) return privateReply(fallback)
    options.schedule(async () => {
      const text = await options.verificationText?.(guildId).catch(() => null)
      await options.edit(interaction, { content: text?.why || fallback, allowed_mentions: { parse: [] } }).catch(() => {})
    })
    return json({ type: 5, data: { flags: 64 } })
  }

  if (interaction.type === 3 && interaction.componentType === 2 && interaction.customId.startsWith('prism:role:')) {
    const guildId = recordPayload?.guild_id
    const member = record(recordPayload?.member)
    const user = record(member?.user)
    const userId = user?.id
    const change = options.changeRole
    const unavailable = locale === 'th' ? 'ปุ่มบทบาทนี้ใช้ไม่ได้ โปรดติดต่อผู้ดูแลเซิร์ฟเวอร์' : 'This role is unavailable. Contact a server manager.'
    if (!change || !isSnowflake(guildId) || !isSnowflake(userId) || user?.bot === true || member?.pending === true) return privateReply(unavailable)
    const copy = locale === 'th' ? { added: 'เพิ่มบทบาทให้แล้ว', removed: 'นำบทบาทออกแล้ว', verified: '✅ ยืนยันตัวตนสำเร็จ ยินดีต้อนรับ!', unavailable }
      : { added: 'Role added.', removed: 'Role removed.', verified: '✅ You’re verified. Welcome!', unavailable }
    options.schedule(async () => {
      const result = await change({ customId: interaction.customId, guildId, userId }).catch(() => 'unavailable' as const)
      const custom = result === 'verified' ? (await options.verificationText?.(guildId).catch(() => null))?.success : ''
      await options.edit(interaction, { content: custom || copy[result], allowed_mentions: { parse: [] } }).catch(() => {})
    })
    return json({ type: 5, data: { flags: 64 } })
  }

  if (interaction.type === 3 && interaction.componentType === 3 && interaction.customId.startsWith('prism:menu:')) {
    const guildId = recordPayload?.guild_id
    const member = record(recordPayload?.member)
    const user = record(member?.user)
    const userId = user?.id
    const values = record(recordPayload?.data)?.values
    const held = Array.isArray(member?.roles) ? member.roles.filter(isSnowflake) : null
    const change = options.changeMenu
    const thai = locale === 'th'
    const unavailable = thai ? 'เมนูบทบาทนี้ใช้ไม่ได้ โปรดติดต่อผู้ดูแลเซิร์ฟเวอร์' : 'This role menu is unavailable. Contact a server manager.'
    if (!change || !isSnowflake(guildId) || !isSnowflake(userId) || user?.bot === true || member?.pending === true || !held
      || !Array.isArray(values) || !values.every(isSnowflake)) return privateReply(unavailable)
    options.schedule(async () => {
      const result = await change({ customId: interaction.customId, guildId, userId, message: recordPayload?.message, held, selected: values })
        .catch(() => 'unavailable' as const)
      const mention = (ids: string[]) => ids.map(id => `<@&${id}>`).join(', ')
      const content = result === 'unavailable' ? unavailable : [
        result.added.length ? (thai ? 'เพิ่ม ' : 'Added ') + mention(result.added) : '',
        result.removed.length ? (thai ? 'นำออก ' : 'Removed ') + mention(result.removed) : '',
        result.failed ? (thai ? `เปลี่ยนไม่สำเร็จ ${result.failed} บทบาท` : `${result.failed} role change${result.failed === 1 ? '' : 's'} failed.`) : '',
      ].filter(Boolean).join('\n') || (thai ? 'บทบาทของคุณตรงกับที่เลือกอยู่แล้ว' : 'Your roles already match your choice.')
      await options.edit(interaction, { content, allowed_mentions: { parse: [] } }).catch(() => {})
    })
    return json({ type: 5, data: { flags: 64 } })
  }

  const statusCommand = interaction.type === 2 && interaction.commandType === 1 && interaction.command === 'prism-status'
  const refreshButton = interaction.type === 3 && interaction.componentType === 2
    && interaction.customId === REFRESH_ID
  if (!statusCommand && !refreshButton) {
    return privateReply(copy.unsupported)
  }

  options.schedule(async () => {
    try {
      await options.edit(interaction, statusMessage(locale))
    } catch (error) {
      // Log only the failure class. Discord tokens appear in the request URL.
      console.error('Discord original response edit failed', error instanceof Error ? error.name : 'UnknownError')
    }
  })
  return refreshButton ? json({ type: 6 }) : json({ type: 5, data: { flags: 64 } })
}

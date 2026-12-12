import { isSnowflake } from '../../types/discord'
import { permissionBits as p } from '../discord/permissions'
import { isRecord, type AntiNukeAction, type CommunitySettings, type Facet, type ShardSettings } from './settings'

// Pure helpers for Wave 3: slash command definitions and option parsing, mini-game outcomes, chamber names,
// starboard posts, reminders, auto delete selection and Anti-nuke audit entries. No I/O here.

// ---------- Slash commands ----------

export type CommandOption = {
  type: number; name: string; description: string; required?: boolean
  min_value?: number; max_value?: number; min_length?: number; max_length?: number
  choices?: { name: string; value: string }[]; options?: CommandOption[]
}
// default_member_permissions: decimal permission bits; Discord hides the command from members without them.
export type GuildCommand = { name: string; description: string; options?: CommandOption[]; default_member_permissions?: string }

const sub = (name: string, description: string, options: CommandOption[] = []): CommandOption => ({ type: 1, name, description, options })

export function toolCommands(settings: Pick<CommunitySettings, 'shards' | 'profiles' | 'chambers' | 'reminders'>): GuildCommand[] {
  const commands: GuildCommand[] = []
  const shards = settings.shards
  if (shards.enabled) {
    const bet: CommandOption = { type: 4, name: 'bet', description: 'Shards to bet', required: true, min_value: 10, max_value: shards.maxBet }
    commands.push({ name: 'shards', description: 'Shards: balance, daily, work and games', options: [
      sub('balance', 'Show your Shards balance'),
      sub('daily', 'Collect your daily Shards (resets at midnight, Bangkok time)'),
      sub('work', 'Work for a few Shards'),
      ...(shards.games ? [
        sub('coinflip', 'Bet Shards on a coin flip', [bet, { type: 3, name: 'side', description: 'Heads or tails', required: true,
          choices: [{ name: 'Heads', value: 'heads' }, { name: 'Tails', value: 'tails' }] }]),
        sub('dice', 'Guess the die roll and win five times your bet', [bet, { type: 4, name: 'number', description: 'Your guess', required: true, min_value: 1, max_value: 6 }]),
        sub('slots', 'Spin three reels: three of a kind pays up to ten times your bet', [bet]),
        sub('blackjack', 'Play a hand of blackjack against the dealer', [bet]),
      ] : []),
      sub('pay', 'Give some of your Shards to another member', [
        { type: 6, name: 'member', description: 'Who receives the Shards', required: true },
        { type: 4, name: 'amount', description: 'How many Shards', required: true, min_value: 1, max_value: 1_000_000 },
      ]),
      sub('leaderboard', 'Show the 10 members with the most Shards'),
      sub('history', 'Show your last 10 Shards changes'),
    ] })
  }
  if (settings.profiles.enabled) {
    commands.push({ name: 'profile', description: 'Show or edit a server profile', options: [
      sub('view', 'Show a profile', [{ type: 6, name: 'member', description: 'Whose profile to show' }]),
      sub('bio', 'Set your profile bio', [{ type: 3, name: 'text', description: 'Up to 160 characters. Leave empty to clear.', max_length: 160 }]),
    ] })
  }
  if (settings.chambers.enabled) {
    commands.push({ name: 'chamber', description: 'Manage your private voice Chamber', options: [
      sub('name', 'Rename your Chamber (once every 10 minutes)', [{ type: 3, name: 'name', description: 'New name', required: true, min_length: 1, max_length: 40 }]),
      sub('limit', 'Set how many members can join', [{ type: 4, name: 'members', description: '0 for no limit', required: true, min_value: 0, max_value: 99 }]),
      sub('lock', 'Only members already inside can stay; nobody new can join'),
      sub('unlock', 'Let members join again'),
      sub('claim', 'Claim the Chamber you are in after the owner leaves'),
      sub('transfer', 'Give your Chamber to another member in the room', [
        { type: 6, name: 'member', description: 'New owner', required: true },
      ]),
      sub('hide', 'Hide your Chamber from members without explicit access'),
      sub('show', 'Restore normal visibility for your Chamber'),
    ] })
  }
  if (settings.reminders.enabled) {
    commands.push({ name: 'remind', description: 'Set a reminder in this channel', options: [
      sub('set', 'Remind you after a delay', [
        { type: 4, name: 'minutes', description: 'Minutes from now (1 to 43200)', required: true, min_value: 1, max_value: 43_200 },
        { type: 3, name: 'text', description: 'What to remind you about', required: true, min_length: 1, max_length: 300 },
      ]),
      sub('list', 'Show your reminders'),
      sub('cancel', 'Cancel one of your reminders', [{ type: 4, name: 'id', description: 'Reminder number from /remind list', required: true, min_value: 1 }]),
    ] })
  }
  return commands
}

// Comparable form of a command, so saving twice makes no further changes in Discord.
export function commandShape(command: { description?: unknown; options?: unknown; default_member_permissions?: unknown }): string {
  const option = (value: unknown): unknown => {
    if (!isRecord(value)) return null
    const keys = ['type', 'name', 'description', 'required', 'min_value', 'max_value', 'min_length', 'max_length'] as const
    const shaped: Record<string, unknown> = {}
    for (const key of keys) if (value[key] !== undefined && !(key === 'required' && value[key] === false)) shaped[key] = value[key]
    if (Array.isArray(value.choices) && value.choices.length) shaped.choices = value.choices.map(choice => isRecord(choice) ? { name: choice.name, value: choice.value } : null)
    if (Array.isArray(value.options) && value.options.length) shaped.options = value.options.map(option)
    return shaped
  }
  const permissions = typeof command.default_member_permissions === 'string' ? { default_member_permissions: command.default_member_permissions } : {}
  return JSON.stringify({ description: command.description ?? '', options: Array.isArray(command.options) ? command.options.map(option) : [], ...permissions })
}

export type CommandInput = { sub: string | null; values: Record<string, string | number | boolean> }

// Reads the chosen subcommand and its option values from an interaction's data.
export function commandInput(data: unknown): CommandInput {
  const values: Record<string, string | number | boolean> = {}
  if (!isRecord(data) || !Array.isArray(data.options)) return { sub: null, values }
  const first: unknown = data.options[0]
  const read = (list: unknown) => {
    if (!Array.isArray(list)) return
    for (const item of list.slice(0, 10)) if (isRecord(item) && typeof item.name === 'string'
      && ['string', 'number', 'boolean'].includes(typeof item.value)) values[item.name] = item.value as string | number | boolean
  }
  if (isRecord(first) && first.type === 1 && typeof first.name === 'string') {
    read(first.options)
    return { sub: first.name, values }
  }
  read(data.options)
  return { sub: null, values }
}

// ---------- Shards ----------

// The Shards day turns over at midnight Bangkok time (UTC+7).
export const bangkokDay = (time = Date.now()) => new Date(time + 7 * 3_600_000).toISOString().slice(0, 10)

export type GameResult = { won: boolean; amount: number; detail: string }

export function coinflip(bet: number, side: 'heads' | 'tails', roll: number): GameResult {
  const landed = roll < 0.5 ? 'heads' : 'tails'
  return { won: landed === side, amount: landed === side ? bet : -bet, detail: `The coin landed on **${landed}**.` }
}

// A correct guess pays five times the bet (four times as profit); a wrong one loses the bet.
export function dice(bet: number, guess: number, rolled: number): GameResult {
  return { won: rolled === guess, amount: rolled === guess ? bet * 4 : -bet, detail: `The die rolled **${rolled}**.` }
}

export const slotSymbols = ['🍒', '🍋', '🔔', '💎', '7️⃣'] as const
const slotPayout: Record<(typeof slotSymbols)[number], number> = { '🍒': 4, '🍋': 4, '🔔': 4, '💎': 7, '7️⃣': 10 }

// Three of a kind pays the bet times the symbol's multiplier (7️⃣ ×10, 💎 ×7, others ×4); two of a kind returns
// the bet; anything else loses it. Each reel is an index into slotSymbols.
export function slots(bet: number, reels: readonly [number, number, number]): GameResult {
  const [a, b, c] = reels.map(index => slotSymbols[index] ?? slotSymbols[0])
  const line = `[ ${a} ${b} ${c} ]`
  if (a === b && b === c) return { won: true, amount: bet * (slotPayout[a!] - 1), detail: `${line} Three of a kind!` }
  if (a === b || b === c || a === c) return { won: false, amount: 0, detail: `${line} Two of a kind returns your bet.` }
  return { won: false, amount: -bet, detail: line }
}

export function validBet(value: unknown, settings: ShardSettings): value is number {
  return typeof value === 'number' && Number.isInteger(value) && value >= 10 && value <= settings.maxBet
}

export const workAmount = (settings: ShardSettings, roll: number) =>
  settings.workMin + Math.floor(roll * (settings.workMax - settings.workMin + 1))

export const shardText = (value: number) => `${value.toLocaleString('en')} Shard${Math.abs(value) === 1 ? '' : 's'}`

// ---------- Profiles ----------

// Facets a member holds: awarded ones plus any whose level requirement they have reached.
export function heldFacets(facets: Facet[], awarded: string[], level: number) {
  return facets.filter(facet => awarded.includes(facet.id) || (facet.autoLevel !== null && level >= facet.autoLevel))
}

export function profileText(input: { userId: string; bio: string; level: number; xp: number; balance: number; facets: Facet[]; light: boolean; shards: boolean }, locale: 'th' | 'en' = 'en') {
  const th = locale === 'th'
  const lines = [`**${th ? 'โปรไฟล์' : 'Profile'}** · <@${input.userId}>`]
  if (input.bio) lines.push(`> ${input.bio.replace(/\n/g, ' ')}`)
  const stats = [
    input.light ? `${th ? 'เลเวล Light' : 'Light level'} **${input.level}** (${input.xp.toLocaleString('en')} Light)` : null,
    input.shards ? `**${shardText(input.balance)}**` : null,
  ].filter(Boolean)
  if (stats.length) lines.push(stats.join(' · '))
  lines.push(input.facets.length ? 'Facets: ' + input.facets.map(facet => `${facet.emoji ? facet.emoji + ' ' : ''}**${facet.name}**`).join(', ')
    : th ? 'ยังไม่มี Facet' : 'No Facets yet.')
  return lines.join('\n')
}

/** /remind and /profile replies in the member's language. */
export function reminderText(locale: 'th' | 'en') {
  const th = locale === 'th'
  return {
    off: th ? 'การเตือนความจำปิดอยู่ในเซิร์ฟเวอร์นี้' : 'Reminders are turned off in this server.',
    loadFailed: th ? 'Prism โหลดรายการเตือนของคุณไม่ได้ตอนนี้' : 'Prism could not load your reminders right now.',
    listTitle: th ? 'รายการเตือนของคุณ:' : 'Your reminders:',
    none: th ? 'คุณยังไม่มีการเตือน' : 'You have no reminders.',
    badId: th ? 'ใช้หมายเลขจาก /remind list' : 'Use a reminder number from /remind list.',
    cancelFailed: th ? 'Prism ยกเลิกการเตือนไม่ได้ตอนนี้' : 'Prism could not cancel the reminder right now.',
    cancelled: (id: number) => th ? `ยกเลิกการเตือน #${id} แล้ว` : `Cancelled reminder #${id}.`,
    notFound: th ? 'ไม่พบการเตือนนี้ หรือส่งไปแล้ว/ยกเลิกไปแล้ว' : 'That reminder was not found, or it was already sent or cancelled.',
    minutes: th ? 'เลือกเวลา 1 ถึง 43,200 นาที (30 วัน)' : 'Choose from 1 to 43,200 minutes (30 days).',
    noText: th ? 'บอก Prism ว่าจะให้เตือนเรื่องอะไร' : 'Tell Prism what to remind you about.',
    saveFailed: th ? 'Prism บันทึกการเตือนไม่ได้ตอนนี้' : 'Prism could not save the reminder right now.',
    limit: (max: number) => th ? `ตั้งการเตือนได้สูงสุด ${max} อันพร้อมกัน ยกเลิกอันเก่าด้วย /remind cancel` : `You can have up to ${max} reminders at a time. Cancel one with /remind cancel.`,
    set: (id: number | string, runAt: Date) => th ? `ตั้งการเตือน **#${id}** เวลา <t:${Math.floor(runAt.getTime() / 1000)}:f> ในห้องนี้แล้ว`
      : `Reminder **#${id}** set for <t:${Math.floor(runAt.getTime() / 1000)}:f> in this channel.`,
    profileOff: th ? 'โปรไฟล์ปิดอยู่ในเซิร์ฟเวอร์นี้' : 'Profiles are turned off in this server.',
    bioSaved: th ? 'บันทึก bio แล้ว' : 'Your bio is saved.',
    bioCleared: th ? 'ล้าง bio แล้ว' : 'Your bio is cleared.',
    bioFailed: th ? 'Prism บันทึก bio ไม่ได้ตอนนี้' : 'Prism could not save your bio right now.',
    profileFailed: th ? 'Prism โหลดโปรไฟล์นี้ไม่ได้ตอนนี้' : 'Prism could not load that profile right now.',
  }
}

// Plain text with mentions defused, for text members type.
export const plainText = (value: string, max: number) =>
  value.replace(/[\u0000-\u0008\u000b-\u001f\u007f]/g, '').replace(/@(everyone|here)/gi, '@​$1').replace(/<@[!&]?(\d+)>/g, '@$1').trim().slice(0, max)

// ---------- Chambers ----------

export { chamberName } from './chamber-name'

export const chamberBotPermissions = p.VIEW_CHANNEL | p.MANAGE_CHANNELS | p.MOVE_MEMBERS | p.CONNECT

// ---------- Starboard ----------

export function countStars(users: unknown, authorId: string | null) {
  if (!Array.isArray(users)) return 0
  return users.filter(user => isRecord(user) && isSnowflake(user.id) && user.bot !== true && user.id !== authorId).length
}

export function starboardPayload(input: {
  guildId: string; channelId: string; messageId: string; emoji: string; stars: number; message: Record<string, unknown>
}) {
  const author = isRecord(input.message.author) ? input.message.author : {}
  const name = typeof author.global_name === 'string' ? author.global_name : typeof author.username === 'string' ? author.username : 'Member'
  const content = typeof input.message.content === 'string' ? input.message.content.slice(0, 2000) : ''
  const attachments = Array.isArray(input.message.attachments) ? input.message.attachments : []
  const image = attachments.find(item => isRecord(item) && typeof item.content_type === 'string' && item.content_type.startsWith('image/')
    && typeof item.url === 'string' && item.url.startsWith('https://')) as Record<string, string> | undefined
  const link = `https://discord.com/channels/${input.guildId}/${input.channelId}/${input.messageId}`
  return {
    content: `${input.emoji} **${input.stars}** · <#${input.channelId}>`,
    embeds: [{
      author: { name: name.slice(0, 256) },
      description: content || (attachments.length ? '' : '*No text*'),
      ...(image ? { image: { url: image.url } } : {}),
      fields: [{ name: 'Source', value: `[Jump to message](${link})` }],
      timestamp: typeof input.message.timestamp === 'string' ? input.message.timestamp : undefined,
      color: 0xf5c84c,
    }],
    allowed_mentions: { parse: [] },
  }
}

// ---------- Auto delete ----------

const discordEpoch = 1_420_070_400_000n
export const snowflakeTime = (id: string) => Number((BigInt(id) >> 22n) + discordEpoch)

// Splits messages older than the rule into those Discord can bulk delete (under 14 days old) and the rest.
export function expiredMessages(messages: unknown, afterMinutes: number, keepPinned: boolean, now = Date.now()) {
  const cutoff = now - afterMinutes * 60_000
  const bulkLimit = now - 14 * 86_400_000 + 3_600_000
  const bulk: string[] = []
  const single: string[] = []
  if (!Array.isArray(messages)) return { bulk, single }
  for (const message of messages) {
    if (!isRecord(message) || !isSnowflake(message.id) || (keepPinned && message.pinned === true)) continue
    const time = snowflakeTime(message.id)
    if (time > cutoff) continue
    if (time > bulkLimit) bulk.push(message.id)
    else single.push(message.id)
  }
  return { bulk: bulk.slice(0, 100), single: single.slice(0, 5) }
}

// ---------- Anti-nuke ----------

export const auditActionTypes: Record<number, AntiNukeAction> = { 12: 'channelDelete', 32: 'roleDelete', 20: 'kick', 22: 'ban', 50: 'webhookCreate', 28: 'botAdd' }
export const antiNukeLabels: Record<AntiNukeAction, string> = {
  channelDelete: 'Channel deleted', roleDelete: 'Role deleted', kick: 'Member kicked', ban: 'Member banned', webhookCreate: 'Webhook created', botAdd: 'Bot added',
}

export const dangerousPermissions = p.ADMINISTRATOR | p.MANAGE_GUILD | p.MANAGE_ROLES | p.MANAGE_CHANNELS | p.BAN_MEMBERS | p.KICK_MEMBERS | p.MANAGE_WEBHOOKS

export type AuditEntryEvent = { kind: 'audit'; id: string; actionType: number; actorId: string; targetId: string | null }

export function parseAuditEvent(value: unknown): AuditEntryEvent | null {
  if (!isRecord(value) || value.kind !== 'audit' || !isSnowflake(value.id) || typeof value.actionType !== 'number'
    || !isSnowflake(value.actorId) || (value.targetId !== null && !isSnowflake(value.targetId))) return null
  return { kind: 'audit', id: value.id, actionType: value.actionType, actorId: value.actorId, targetId: value.targetId as string | null }
}

// The time bucket for "one response per actor per window".
export const windowKey = (actorId: string, windowSeconds: number, now = Date.now()) => `${actorId}:${Math.floor(now / (windowSeconds * 1000))}`

export function antiNukeAlert(input: { actorId: string; action: AntiNukeAction; count: number; windowSeconds: number; stripped: string[]; note: string | null }) {
  const lines = [
    `**Anti-nuke alert** · <@${input.actorId}> made ${input.count} destructive changes within ${input.windowSeconds} seconds (latest: ${antiNukeLabels[input.action].toLowerCase()}).`,
    input.stripped.length ? `Prism removed ${input.stripped.length} role${input.stripped.length === 1 ? '' : 's'} with dangerous permissions: ${input.stripped.map(id => `<@&${id}>`).join(', ')}.` : 'Prism did not change any roles (alert-only mode or nothing it could remove).',
    input.note,
    'Review the server audit log and restore anything that was removed.',
  ].filter(Boolean)
  return { content: lines.join('\n'), allowed_mentions: { parse: [] } }
}

// ---------- What the Member Worker forwards ----------

// Sent with every relay answer so the worker forwards only lobby joins, Chamber exits, starboard reactions
// and audit log entries the server cares about.
export type FeatureRules = { lobbyChannelId: string | null; chambers: boolean; starEmoji: string | null; antiNuke: boolean }

export function featureRules(settings: CommunitySettings | null): FeatureRules {
  return {
    lobbyChannelId: settings?.chambers.enabled ? settings.chambers.lobbyChannelId : null,
    chambers: settings?.chambers.enabled ?? false,
    starEmoji: settings?.starboard.enabled ? settings.starboard.emoji : null,
    antiNuke: settings?.antiNuke.enabled ?? false,
  }
}

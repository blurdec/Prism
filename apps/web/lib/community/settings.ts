import { isSnowflake } from '../../types/discord'
import { levelThemeIds, type LevelThemeId } from './level-themes'
import { shortCommandNames } from '../discord/short-commands'
import { defaultForms, parseForms, type FormSettings } from './forms'

// Wave 2 settings live in prism.guilds.settings_json next to the Wave 1 modules, one key per module.
// Tickets and Light (levels) also mirror their on/off switch into the existing ticketEnabled and
// xpEnabled / levelNotifications keys, so older dashboard views read the same state.

export const communityModules = ['tickets', 'levels', 'customCommands', 'autoresponders',
  'shards', 'profiles', 'chambers', 'starboard', 'reminders', 'autoDelete', 'staff', 'antiNuke', 'modCommands', 'forms', 'partners', 'verification', 'birthdays', 'timedRoles'] as const
export type CommunityModule = (typeof communityModules)[number]

export const communityLimits = {
  ticketTitle: 100, ticketMessage: 1000, levelTitle: 120, levelMessage: 500, buttonLabel: 40, products: 25, productName: 80, productPrice: 40, productDescription: 90, transcriptDays: [7, 365] as const,
  xp: [1, 200] as const, voiceXp: [1, 30] as const, cooldownSeconds: [30, 3600] as const, ignored: 25, rewards: 10, rewardLevel: [1, 200] as const,
  commands: 10, commandName: 32, commandDescription: 100, response: 1000,
  autoresponders: 20, trigger: 100, triggerCooldown: [0, 3600] as const, triggerChannels: 25, triggerRoles: 10, embedTitle: 256,
} as const

export const postLimits = {
  question: 300, answer: 55, answers: [2, 10] as const, pollHours: [1, 768] as const,
  eventName: 100, eventDescription: 1000, location: 100, eventDays: 365,
  prize: 100, winners: [1, 20] as const, giveawayMinutes: [1, 43_200] as const,
} as const

export type TicketSettings = {
  enabled: boolean; categoryId: string | null; staffRoleId: string | null; logChannelId: string | null
  title: string; message: string; buttonLabel: string; transcripts: boolean; transcriptDays: number; deleteOnClose: boolean
  panelChannelId: string | null; panelMessageId: string | null
  // Panel decoration: accent colour (#rrggbb), a banner under the text, a small picture beside it and an emoji on the button.
  panelColor: string; panelImage: string; panelThumbnail: string; buttonEmoji: string
  // Products in a menu on the panel. Picking one opens a ticket that starts with the order details.
  products: TicketProduct[]
}
export type TicketProduct = { name: string; price: string; description: string }

export type LevelReward = { level: number; roleId: string }
export type LevelSettings = {
  enabled: boolean; announce: boolean; announceChannelId: string | null; minXp: number; maxXp: number; cooldownSeconds: number
  ignoredChannelIds: string[]; ignoredRoleIds: string[]; rewards: LevelReward[]; keepRewards: boolean
  voiceEnabled: boolean; voiceXpPerMinute: number
  card: LevelCard
}
/** How the level-up message looks: a decorated card with a spectrum progress bar, or one plain line. */
/** How the level-up message looks: a decorated card, a generated picture, or one plain line. */
export type LevelCard = {
  style: 'card' | 'image' | 'text'; theme: LevelThemeId; title: string; message: string; color: string
  /** Banner under the card. */ image: string
  /** Background of the generated picture. */ background: string
  showAvatar: boolean; showProgress: boolean
}
export function defaultLevelCard(): LevelCard {
  return { style: 'card', theme: 'prism', title: '✨ เลเวลอัป!', message: '{member} ขึ้นเป็น **เลเวล {level}** แล้ว ส่องแสงต่อไปนะ', color: '#a5a1ff', image: '', background: '', showAvatar: true, showProgress: true }
}

export const commandAccessLimit = 10
export type CommandAccess = { channels: string[]; roles: string[] }
export type CustomCommand = {
  name: string; description: string; response: string; private: boolean; roleId: string | null
  access?: CommandAccess
  // Optional embed reply with a picture, such as a payment QR code. Both are set together.
  image?: string; color?: string
}

export function canRunCustomCommand(command: CustomCommand, channelId: string, roleIds: readonly string[]) {
  const access = command.access
  return !access || ((!access.channels.length || access.channels.includes(channelId))
    && (!access.roles.length || roleIds.some(roleId => access.roles.includes(roleId))))
}
export const triggerMatches = ['exact', 'contains', 'starts', 'ends'] as const
export type TriggerMatch = (typeof triggerMatches)[number]
export type Autoresponder = {
  id: string; trigger: string; match: TriggerMatch; response: string; roleId: string | null; cooldownSeconds: number; channelIds: string[]
  // Added later; rules saved before default to on, with no ignored channels and no role conditions.
  enabled: boolean; ignoredChannelIds: string[]; requiredRoleIds: string[]; ignoredRoleIds: string[]
  // Reply style. Rules saved before default to a plain text reply.
  replyStyle: 'text' | 'embed'; embedTitle: string; embedColor: string
}

/** Text match shared by the dashboard tester and the server-side check (the Member Worker keeps the same rule). */
export function triggerHits(match: TriggerMatch, trigger: string, content: string) {
  const text = content.trim().toLowerCase()
  const wanted = trigger.trim().toLowerCase()
  if (!text || !wanted) return false
  return match === 'exact' ? text === wanted : match === 'starts' ? text.startsWith(wanted) : match === 'ends' ? text.endsWith(wanted) : text.includes(wanted)
}

/** Channel and role conditions. A thread counts as its parent channel. Ignored lists win over allowed ones. */
export function ruleApplies(rule: Pick<Autoresponder, 'enabled' | 'channelIds' | 'ignoredChannelIds' | 'requiredRoleIds' | 'ignoredRoleIds'>,
  channelId: string | null, parentId: string | null, roles: readonly string[] | null) {
  if (!rule.enabled) return false
  const inList = (list: readonly string[]) => !!channelId && (list.includes(channelId) || (!!parentId && list.includes(parentId)))
  if (rule.channelIds.length && !inList(rule.channelIds)) return false
  if (rule.ignoredChannelIds.length && inList(rule.ignoredChannelIds)) return false
  // Without the member's roles (the dashboard tester) role conditions are not applied.
  if (roles === null) return true
  if (rule.requiredRoleIds.length && !roles.some(role => rule.requiredRoleIds.includes(role))) return false
  return !roles.some(role => rule.ignoredRoleIds.includes(role))
}

export type CommunitySettings = {
  tickets: TicketSettings; levels: LevelSettings; customCommands: CustomCommand[]; autoresponders: Autoresponder[]
  // Dashboard Settings → Music (the top-level musicEnabled key), read here so every command sync keeps /music.
  musicEnabled: boolean
} & ServerToolSettings

export function defaultCommunity(): CommunitySettings {
  return {
    tickets: {
      enabled: false, categoryId: null, staffRoleId: null, logChannelId: null,
      title: 'Need help?', message: 'Press the button to open a private ticket with the staff team.', buttonLabel: 'Open a ticket',
      transcripts: true, transcriptDays: 30, deleteOnClose: false, panelChannelId: null, panelMessageId: null,
      panelColor: '#67e8f9', panelImage: '', panelThumbnail: '', buttonEmoji: '', products: [],
    },
    levels: {
      enabled: false, announce: false, announceChannelId: null, minXp: 15, maxXp: 25, cooldownSeconds: 60,
      ignoredChannelIds: [], ignoredRoleIds: [], rewards: [], keepRewards: true, voiceEnabled: false, voiceXpPerMinute: 5,
      card: defaultLevelCard(),
    },
    customCommands: [],
    autoresponders: [],
    musicEnabled: false,
    ...defaultServerTools(),
  }
}

export function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
}

function inRange(value: unknown, [min, max]: readonly [number, number]): value is number {
  return typeof value === 'number' && Number.isInteger(value) && value >= min && value <= max
}

function exactKeys(value: Record<string, unknown>, keys: readonly string[]) {
  const present = Object.keys(value)
  return present.length === keys.length && present.every(key => keys.includes(key))
}

function idList(value: unknown, limit: number): string[] | null {
  if (!Array.isArray(value) || value.length > limit || !value.every(isSnowflake)) return null
  return new Set(value).size === value.length ? value : null
}

const optionalId = (value: unknown): value is string | null => value === null || isSnowflake(value)

// Visible text: trimmed, within its limit, and free of control characters other than line breaks.
function text(value: unknown, max: number, min = 1): string | null {
  if (typeof value !== 'string') return null
  const trimmed = value.trim()
  return trimmed.length >= min && trimmed.length <= max && !/[\u0000-\u0009\u000b-\u001f\u007f]/.test(trimmed) ? trimmed : null
}

const previousTicketKeys = ['enabled', 'categoryId', 'staffRoleId', 'logChannelId', 'title', 'message', 'buttonLabel', 'transcripts',
  'transcriptDays', 'deleteOnClose', 'panelChannelId', 'panelMessageId'] as const
const decoratedTicketKeys = [...previousTicketKeys, 'panelColor', 'panelImage', 'panelThumbnail', 'buttonEmoji'] as const
const ticketKeys = [...decoratedTicketKeys, 'products'] as const

function ticketProducts(value: unknown): TicketProduct[] | null {
  if (!Array.isArray(value) || value.length > communityLimits.products) return null
  const products: TicketProduct[] = []
  for (const item of value) {
    if (!isRecord(item) || !exactKeys(item, ['name', 'price', 'description'] as const)) return null
    const name = text(item.name, communityLimits.productName)
    const price = typeof item.price === 'string' && item.price.trim().length <= communityLimits.productPrice ? item.price.trim() : null
    const description = typeof item.description === 'string' && item.description.trim().length <= communityLimits.productDescription ? item.description.trim() : null
    if (!name || price === null || description === null) return null
    products.push({ name, price, description })
  }
  return new Set(products.map(product => product.name.toLowerCase())).size === products.length ? products : null
}

/** An https image link, or empty for none. */
export function imageLink(value: unknown): value is string {
  if (value === '') return true
  if (typeof value !== 'string' || value.length > 500) return false
  try {
    const url = new URL(value)
    return url.protocol === 'https:' && !url.username && !url.password
  } catch { return false }
}

/** A unicode emoji (a few characters) or a custom emoji written as <:name:id> / <a:name:id>, or empty for none. */
export function buttonEmoji(value: unknown): { name: string; id?: string; animated?: boolean } | null | undefined {
  if (value === '') return null
  if (typeof value !== 'string' || value.length > 64) return undefined
  const custom = /^<(a?):([a-zA-Z0-9_]{2,32}):(\d{17,20})>$/.exec(value)
  if (custom) return { name: custom[2]!, id: custom[3]!, ...(custom[1] ? { animated: true } : {}) }
  return /^[^\sA-Za-z0-9<>:]{1,8}$/u.test(value) && /\p{Extended_Pictographic}|\p{Regional_Indicator}/u.test(value) ? { name: value } : undefined
}
/** Why a ticket settings form was refused, in words the owner can act on; the parser itself only says yes or no. */
export function ticketProblem(value: unknown): string {
  const v = isRecord(value) ? value : {}
  if (v.enabled === true && (!v.categoryId || !v.staffRoleId)) return 'Choose a ticket category and a staff role before turning tickets on.'
  if (v.deleteOnClose === true && v.transcripts !== true) return 'Turn on transcripts before deleting channels on close, or the conversation is lost.'
  if (typeof v.panelColor === 'string' && !/^#[0-9a-f]{6}$/i.test(v.panelColor)) return 'Use a colour like #67e8f9.'
  if (v.panelImage !== undefined && !imageLink(v.panelImage)) return 'The banner image must be an https:// link.'
  if (v.panelThumbnail !== undefined && !imageLink(v.panelThumbnail)) return 'The small picture must be an https:// link.'
  if (v.buttonEmoji !== undefined && buttonEmoji(v.buttonEmoji) === undefined) return 'Button emoji must be one emoji, like 🎫, or a custom emoji written as <:name:id>.'
  if (v.products !== undefined && !ticketProducts(v.products)) return `Each product needs a name (up to ${communityLimits.productName} characters); price and details are optional. Up to ${communityLimits.products} products.`
  return 'Check the title, message, button label and the number of days transcripts are kept.'
}

const previousLevelKeys = ['enabled', 'announce', 'announceChannelId', 'minXp', 'maxXp', 'cooldownSeconds', 'ignoredChannelIds',
  'ignoredRoleIds', 'rewards', 'keepRewards'] as const
const voiceLevelKeys = [...previousLevelKeys, 'voiceEnabled', 'voiceXpPerMinute'] as const
const levelKeys = [...voiceLevelKeys, 'card'] as const

const firstLevelCardKeys = ['style', 'title', 'message', 'color', 'image', 'showAvatar', 'showProgress']
function levelCard(stored: unknown): LevelCard | null {
  // Cards saved before themes and generated pictures get the Prism theme and no background.
  const value = isRecord(stored) && exactKeys(stored, firstLevelCardKeys) ? { ...stored, theme: 'prism', background: '' } : stored
  if (!isRecord(value) || !exactKeys(value, [...firstLevelCardKeys, 'theme', 'background'])) return null
  const title = value.title === '' ? '' : text(value.title, communityLimits.levelTitle)
  const message = text(value.message, communityLimits.levelMessage)
  if ((value.style !== 'card' && value.style !== 'image' && value.style !== 'text') || typeof value.theme !== 'string'
    || !(levelThemeIds as string[]).includes(value.theme) || !imageLink(value.background) || title === null || !message || typeof value.color !== 'string' || !/^#[0-9a-f]{6}$/i.test(value.color)
    || !imageLink(value.image) || typeof value.showAvatar !== 'boolean' || typeof value.showProgress !== 'boolean') return null
  return { style: value.style, theme: value.theme as LevelThemeId, title, message, color: value.color.toLowerCase(), image: value.image, background: value.background, showAvatar: value.showAvatar, showProgress: value.showProgress }
}

export const commandNamePattern = /^[a-z0-9_-]{1,32}$/
// Names Prism already uses for its own commands. A custom command may not shadow them.
// Includes the short names Discord shows (/play, /daily, /warns ...) and the internal ones they map to.
export const reservedCommandNames = ['help', 'ping', 'prism-status', 'setup', 'rank', 'levels', 'shards', 'cards', 'profile', 'chamber', 'remind', 'timeout', 'untimeout', 'kick', 'ban', 'unban', 'case', 'warn', 'warnings', 'purge', 'music', 'tts', 'ticket', 'spectrum', 'stats', 'goal', 'focus', 'partner', 'birthday', 'temprole', 'giveaway', 'invite', 'invites', 'avatar', 'userinfo', 'serverinfo', 'poll', 'roll', 'choose', ...shortCommandNames]

const parsers: { [K in CommunityModule]: (value: unknown) => CommunitySettings[K] | null } = {
  ...serverToolParsers(),
  tickets(value) {
    if (!isRecord(value)) return null
    const previous = exactKeys(value, previousTicketKeys)
    const decorated = exactKeys(value, decoratedTicketKeys)
    if (!previous && !decorated && !exactKeys(value, ticketKeys)) return null
    const v = previous ? { ...value, panelColor: '#67e8f9', panelImage: '', panelThumbnail: '', buttonEmoji: '', products: [] }
      : decorated ? { ...value, products: [] } : value
    const products = ticketProducts(v.products)
    if (!products) return null
    if (typeof v.panelColor !== 'string' || !/^#[0-9a-f]{6}$/i.test(v.panelColor) || !imageLink(v.panelImage) || !imageLink(v.panelThumbnail)
      || buttonEmoji(v.buttonEmoji) === undefined) return null
    const title = text(v.title, communityLimits.ticketTitle)
    const message = text(v.message, communityLimits.ticketMessage)
    const buttonLabel = text(v.buttonLabel, communityLimits.buttonLabel)
    if (typeof v.enabled !== 'boolean' || typeof v.transcripts !== 'boolean' || typeof v.deleteOnClose !== 'boolean'
      || !optionalId(v.categoryId) || !optionalId(v.staffRoleId) || !optionalId(v.logChannelId)
      || !optionalId(v.panelChannelId) || !optionalId(v.panelMessageId)
      || !title || !message || !buttonLabel || !inRange(v.transcriptDays, communityLimits.transcriptDays)) return null
    // Tickets need somewhere to open and a team to answer them.
    if (v.enabled && (!v.categoryId || !v.staffRoleId)) return null
    // Deleting a channel on close without a transcript would discard the conversation.
    if (v.deleteOnClose && !v.transcripts) return null
    return {
      enabled: v.enabled, categoryId: v.categoryId, staffRoleId: v.staffRoleId, logChannelId: v.logChannelId,
      title, message, buttonLabel, transcripts: v.transcripts, transcriptDays: v.transcriptDays, deleteOnClose: v.deleteOnClose,
      panelChannelId: v.panelChannelId, panelMessageId: v.panelMessageId,
      panelColor: v.panelColor.toLowerCase(), panelImage: v.panelImage as string, panelThumbnail: v.panelThumbnail as string, buttonEmoji: v.buttonEmoji as string,
      products,
    }
  },
  levels(value) {
    if (!isRecord(value)) return null
    const previous = exactKeys(value, previousLevelKeys)
    const voice = exactKeys(value, voiceLevelKeys)
    if (!previous && !voice && !exactKeys(value, levelKeys)) return null
    const v = previous ? { ...value, voiceEnabled: false, voiceXpPerMinute: 5, card: defaultLevelCard() } : voice ? { ...value, card: defaultLevelCard() } : value
    const card = levelCard(v.card)
    if (!card) return null
    const ignoredChannelIds = idList(v.ignoredChannelIds, communityLimits.ignored)
    const ignoredRoleIds = idList(v.ignoredRoleIds, communityLimits.ignored)
    if (typeof v.enabled !== 'boolean' || typeof v.announce !== 'boolean' || typeof v.keepRewards !== 'boolean'
      || typeof v.voiceEnabled !== 'boolean' || !inRange(v.voiceXpPerMinute, communityLimits.voiceXp)
      || !optionalId(v.announceChannelId) || !inRange(v.minXp, communityLimits.xp) || !inRange(v.maxXp, communityLimits.xp)
      || v.maxXp < v.minXp || !inRange(v.cooldownSeconds, communityLimits.cooldownSeconds) || !ignoredChannelIds || !ignoredRoleIds
      || !Array.isArray(v.rewards) || v.rewards.length > communityLimits.rewards) return null
    const rewards: LevelReward[] = []
    for (const reward of v.rewards) {
      if (!isRecord(reward) || !exactKeys(reward, ['level', 'roleId']) || !inRange(reward.level, communityLimits.rewardLevel)
        || !isSnowflake(reward.roleId)) return null
      if (rewards.some(item => item.level === reward.level || item.roleId === reward.roleId)) return null
      rewards.push({ level: reward.level, roleId: reward.roleId })
    }
    rewards.sort((a, b) => a.level - b.level)
    return {
      enabled: v.enabled, announce: v.announce, announceChannelId: v.announceChannelId, minXp: v.minXp, maxXp: v.maxXp,
      cooldownSeconds: v.cooldownSeconds, ignoredChannelIds, ignoredRoleIds, rewards, keepRewards: v.keepRewards,
      voiceEnabled: v.voiceEnabled, voiceXpPerMinute: v.voiceXpPerMinute, card,
    }
  },
  customCommands(value) {
    if (!Array.isArray(value) || value.length > communityLimits.commands) return null
    const commands: CustomCommand[] = []
    for (const item of value) {
      if (!isRecord(item)) return null
      const keys = ['name', 'description', 'response', 'private', 'roleId']
      const hasAccess = Object.hasOwn(item, 'access')
      const hasImage = Object.hasOwn(item, 'image')
      if (!exactKeys(item, [...keys, ...(hasAccess ? ['access'] : []), ...(hasImage ? ['image', 'color'] : [])])) return null
      if (hasImage && (!imageLink(item.image) || !item.image || typeof item.color !== 'string' || !/^#[0-9a-f]{6}$/i.test(item.color))) return null
      let access: CommandAccess | undefined
      if (hasAccess) {
        if (!isRecord(item.access) || !exactKeys(item.access, ['channels', 'roles'])) return null
        const channels = idList(item.access.channels, commandAccessLimit)
        const roles = idList(item.access.roles, commandAccessLimit)
        if (!channels || !roles) return null
        access = { channels, roles }
      }
      const name = typeof item.name === 'string' && commandNamePattern.test(item.name) ? item.name : null
      const description = text(item.description, communityLimits.commandDescription)
      const response = text(item.response, communityLimits.response)
      if (!name || reservedCommandNames.includes(name) || commands.some(command => command.name === name)
        || !description || !response || typeof item.private !== 'boolean' || !optionalId(item.roleId)) return null
      commands.push({ name, description, response, private: item.private, roleId: item.roleId, ...(access && { access }),
        ...(hasImage ? { image: item.image as string, color: (item.color as string).toLowerCase() } : {}) })
    }
    return commands
  },
  autoresponders(value) {
    if (!Array.isArray(value) || value.length > communityLimits.autoresponders) return null
    const rules: Autoresponder[] = []
    for (const item of value) {
      // Fields were added in groups; each group is either all present or all absent (older saves).
      const base = ['id', 'trigger', 'match', 'response', 'roleId', 'cooldownSeconds', 'channelIds']
      const conditionKeys = ['enabled', 'ignoredChannelIds', 'requiredRoleIds', 'ignoredRoleIds']
      const styleKeys = ['replyStyle', 'embedTitle', 'embedColor']
      if (!isRecord(item)) return null
      const keys = Object.keys(item)
      const hasGroup = (group: string[]) => group.every(key => key in item) ? true : group.some(key => key in item) ? null : false
      const conditions = hasGroup(conditionKeys)
      const style = hasGroup(styleKeys)
      if (conditions === null || style === null || !base.every(key => key in item)
        || keys.length !== base.length + (conditions ? conditionKeys.length : 0) + (style ? styleKeys.length : 0)) return null
      const legacy = !conditions
      const enabled = legacy ? true : item.enabled
      const ignoredChannelIds = legacy ? [] : idList(item.ignoredChannelIds, communityLimits.triggerChannels)
      const requiredRoleIds = legacy ? [] : idList(item.requiredRoleIds, communityLimits.triggerRoles)
      const ignoredRoleIds = legacy ? [] : idList(item.ignoredRoleIds, communityLimits.triggerRoles)
      const replyStyle = style ? item.replyStyle : 'text'
      const embedTitle = style ? (typeof item.embedTitle === 'string' && item.embedTitle.trim() === '' ? '' : text(item.embedTitle, communityLimits.embedTitle)) : ''
      const embedColor = style ? item.embedColor : '#a78bfa'
      if ((replyStyle !== 'text' && replyStyle !== 'embed') || embedTitle === null || typeof embedColor !== 'string' || !/^#[0-9a-f]{6}$/i.test(embedColor)) return null
      if (typeof enabled !== 'boolean' || !ignoredChannelIds || !requiredRoleIds || !ignoredRoleIds) return null
      const trigger = text(item.trigger, communityLimits.trigger)
      const response = typeof item.response === 'string' && item.response.trim() === '' ? '' : text(item.response, communityLimits.response)
      const channelIds = idList(item.channelIds, communityLimits.triggerChannels)
      if (typeof item.id !== 'string' || !/^[a-z0-9]{8}$/.test(item.id) || rules.some(rule => rule.id === item.id)
        || !trigger || response === null || !triggerMatches.includes(item.match as TriggerMatch) || !optionalId(item.roleId)
        || !inRange(item.cooldownSeconds, communityLimits.triggerCooldown) || !channelIds) return null
      // A rule must do something: reply, give a role, or both.
      if (!response && !item.roleId) return null
      if (rules.some(rule => rule.trigger.toLowerCase() === trigger.toLowerCase() && rule.match === item.match)) return null
      rules.push({ id: item.id, trigger, match: item.match as TriggerMatch, response, roleId: item.roleId, cooldownSeconds: item.cooldownSeconds, channelIds,
        enabled, ignoredChannelIds, requiredRoleIds, ignoredRoleIds, replyStyle, embedTitle, embedColor: embedColor.toLowerCase() })
    }
    return rules
  },
}

export function isCommunityModule(value: unknown): value is CommunityModule {
  return communityModules.includes(value as CommunityModule)
}

export type CommunityChange = { [K in CommunityModule]: { module: K; settings: CommunitySettings[K] } }[CommunityModule]

export function parseCommunityChange(value: unknown, module?: CommunityModule): CommunityChange | null {
  if (!isRecord(value) || !exactKeys(value, ['module', 'settings']) || !isCommunityModule(value.module)) return null
  if (module && value.module !== module) return null
  const settings = parsers[value.module](value.settings)
  return settings ? { module: value.module, settings } as CommunityChange : null
}

// Lenient read: a stored module that fails validation falls back to its default.
export function readCommunity(value: unknown): CommunitySettings {
  const defaults = defaultCommunity()
  if (!isRecord(value)) return defaults
  const levels = parsers.levels(value.levels) ?? { ...defaults.levels, enabled: value.xpEnabled === true, announce: value.levelNotifications === true }
  return {
    tickets: parsers.tickets(value.tickets) ?? defaults.tickets,
    levels,
    customCommands: parsers.customCommands(value.customCommands) ?? defaults.customCommands,
    autoresponders: parsers.autoresponders(value.autoresponders) ?? defaults.autoresponders,
    shards: parsers.shards(value.shards) ?? defaults.shards,
    profiles: parsers.profiles(value.profiles) ?? defaults.profiles,
    chambers: parsers.chambers(value.chambers) ?? defaults.chambers,
    starboard: parsers.starboard(value.starboard) ?? defaults.starboard,
    reminders: parsers.reminders(value.reminders) ?? defaults.reminders,
    autoDelete: parsers.autoDelete(value.autoDelete) ?? defaults.autoDelete,
    staff: parsers.staff(value.staff) ?? defaults.staff,
    antiNuke: parsers.antiNuke(value.antiNuke) ?? defaults.antiNuke,
    modCommands: parsers.modCommands(value.modCommands) ?? defaults.modCommands,
    forms: parsers.forms(value.forms) ?? defaults.forms,
    partners: parsers.partners(value.partners) ?? defaults.partners,
    verification: parsers.verification(value.verification) ?? defaults.verification,
    birthdays: parsers.birthdays(value.birthdays) ?? defaults.birthdays,
    timedRoles: parsers.timedRoles(value.timedRoles) ?? defaults.timedRoles,
    musicEnabled: value.musicEnabled === true,
  }
}

// Keys written next to a module so the older settings view stays in sync.
export function mirroredKeys(change: CommunityChange): Record<string, unknown> {
  if (change.module === 'tickets') return { ticketEnabled: change.settings.enabled }
  if (change.module === 'levels') return { xpEnabled: change.settings.enabled, levelNotifications: change.settings.announce }
  return {}
}

// ---------- Wave 3: Shards, Profiles & Facets, Chambers, Starboard, Reminders, Auto delete, Staff, Anti-nuke ----------

export const toolLimits = {
  shardAmount: [1, 100_000] as const, workCooldownMinutes: [5, 1440] as const, maxBet: [10, 1_000_000] as const,
  facets: 20, facetName: 32, facetDescription: 100, facetLevel: [1, 200] as const, bio: 160,
  chamberName: 40, userLimit: [0, 99] as const, verifyWhy: 1000, verifySuccess: 500, birthdayMessage: 500, timedRoleDays: [0, 365] as const, partnerTitle: 120, partnerMessage: 1000, partnerName: 100,
  starThreshold: [1, 50] as const, starIgnored: 25,
  remindersPerMember: [1, 10] as const, scheduledPerGuild: 25, scheduledContent: 2000, reminderContent: 300,
  autoDeleteRules: 10, autoDeleteMinutes: [1, 10_080] as const,
  managers: 10, antiNukeThreshold: [2, 20] as const, antiNukeWindow: [10, 600] as const, trusted: 25,
  adjust: [-1_000_000, 1_000_000] as const, reason: 200,
} as const

export const staffModules = ['tickets', 'levels', 'community', 'automation', 'cases', 'shards', 'profiles', 'chambers', 'starboard', 'scheduled', 'autoDelete'] as const
export type StaffModule = (typeof staffModules)[number]
export const staffModuleLabels: Record<StaffModule, string> = {
  tickets: 'Tickets', levels: 'Light · Levels', community: 'Events, polls & giveaways', automation: 'Rays · Commands & autoresponders',
  cases: 'Moderation cases', shards: 'Shards', profiles: 'Profiles & Facets', chambers: 'Chambers', starboard: 'Starboard',
  scheduled: 'Scheduled messages & reminders', autoDelete: 'Auto delete & slowmode',
}

export const antiNukeActions = ['channelDelete', 'roleDelete', 'ban', 'kick', 'webhookCreate', 'botAdd'] as const
export type AntiNukeAction = (typeof antiNukeActions)[number]

export type ShardSettings = { enabled: boolean; dailyAmount: number; workMin: number; workMax: number; workCooldownMinutes: number; games: boolean; maxBet: number }
export type Facet = { id: string; name: string; emoji: string; description: string; autoLevel: number | null }
export type ProfileSettings = { enabled: boolean; facets: Facet[] }
export type ChamberSettings = { enabled: boolean; lobbyChannelId: string | null; categoryId: string | null; nameTemplate: string; userLimit: number }
export type StarboardSettings = { enabled: boolean; channelId: string | null; emoji: string; threshold: number; ignoredChannelIds: string[] }
export type ReminderSettings = { enabled: boolean; maxPerMember: number }
// Registers /timeout, /kick and /ban in the server. Discord shows them only to members with the matching permission.
export type ModCommandSettings = { enabled: boolean }
export type AutoDeleteRule = { id: string; channelId: string; afterMinutes: number; keepPinned: boolean }
export type AutoDeleteSettings = { rules: AutoDeleteRule[] }
export type StaffManager = { roleId: string; modules: StaffModule[] }
export type StaffSettings = { managers: StaffManager[] }
export type AntiNukeSettings = {
  enabled: boolean; mode: 'alert' | 'strip'; logChannelId: string | null; threshold: number; windowSeconds: number
  actions: AntiNukeAction[]; trustedUserIds: string[]; trustedRoleIds: string[]
}

export type ServerToolSettings = {
  shards: ShardSettings; profiles: ProfileSettings; chambers: ChamberSettings; starboard: StarboardSettings
  reminders: ReminderSettings; autoDelete: AutoDeleteSettings; staff: StaffSettings; antiNuke: AntiNukeSettings
  modCommands: ModCommandSettings
  forms: FormSettings
  partners: PartnerSettings
  verification: VerificationSettings
  birthdays: BirthdaySettings
  timedRoles: TimedRoleSettings
}

/** /birthday: members save a day and month; Prism posts a greeting at midnight Bangkok time and gives an optional role for 24 hours. */
export type BirthdaySettings = { enabled: boolean; channelId: string | null; roleId: string | null; message: string; color: string }

/** /temprole: staff give a role that Prism removes when the time is up. */
export type TimedRoleSettings = { enabled: boolean }

/** Texts for the verification panel: the "why verify" answer (empty hides the button) and the reply after verifying. */
export type VerificationSettings = { why: string; success: string }

/** /partner: staff log a partnership; Prism posts a thank-you with that staff member's weekly and total count. */
export type PartnerSettings = { enabled: boolean; channelId: string | null; staffRoleId: string | null; title: string; message: string; color: string; image: string }

export function defaultServerTools(): ServerToolSettings {
  return {
    shards: { enabled: false, dailyAmount: 100, workMin: 20, workMax: 60, workCooldownMinutes: 60, games: true, maxBet: 500 },
    profiles: { enabled: false, facets: [] },
    chambers: { enabled: false, lobbyChannelId: null, categoryId: null, nameTemplate: '{name}’s Chamber', userLimit: 0 },
    starboard: { enabled: false, channelId: null, emoji: '⭐', threshold: 3, ignoredChannelIds: [] },
    reminders: { enabled: false, maxPerMember: 3 },
    modCommands: { enabled: false },
    forms: defaultForms(),
    partners: {
      enabled: false, channelId: null, staffRoleId: null, title: '🤝 ขอบคุณสำหรับพาร์ทเนอร์',
      message: '✿ พาร์ทเนอร์: {partner}\n✿ ดูแลโดย: {staff}\n✿ สัปดาห์นี้: {week} · ทั้งหมด: {total}', color: '#f9a8d4', image: '',
    },
    verification: { why: '', success: '' },
    birthdays: { enabled: false, channelId: null, roleId: null, message: '🎂 สุขสันต์วันเกิด {members}! ขอให้ปีนี้เป็นปีที่ดีที่สุดนะ', color: '#f9a8d4' },
    timedRoles: { enabled: false },
    autoDelete: { rules: [] },
    staff: { managers: [] },
    antiNuke: { enabled: false, mode: 'alert', logChannelId: null, threshold: 3, windowSeconds: 60, actions: [...antiNukeActions], trustedUserIds: [], trustedRoleIds: [] },
  }
}

// A Unicode emoji (no custom <:emoji:id>, mentions or plain text): one to eight non-ASCII characters.
export const isUnicodeEmoji = (value: unknown): value is string => typeof value === 'string' && /^[^\x00-\x7f]{1,8}$/.test(value)
const shortId = (value: unknown): value is string => typeof value === 'string' && /^[a-z0-9]{8}$/.test(value)

function subset<T extends string>(value: unknown, allowed: readonly T[]): T[] | null {
  if (!Array.isArray(value) || value.length > allowed.length || new Set(value).size !== value.length) return null
  return value.every(item => allowed.includes(item as T)) ? value as T[] : null
}

function serverToolParsers(): { [K in keyof ServerToolSettings]: (value: unknown) => ServerToolSettings[K] | null } {
  return {
    shards(value) {
      const keys = ['enabled', 'dailyAmount', 'workMin', 'workMax', 'workCooldownMinutes', 'games', 'maxBet']
      if (!isRecord(value) || !exactKeys(value, keys)) return null
      const v = value
      if (typeof v.enabled !== 'boolean' || typeof v.games !== 'boolean' || !inRange(v.dailyAmount, toolLimits.shardAmount)
        || !inRange(v.workMin, toolLimits.shardAmount) || !inRange(v.workMax, toolLimits.shardAmount) || v.workMax < v.workMin
        || !inRange(v.workCooldownMinutes, toolLimits.workCooldownMinutes) || !inRange(v.maxBet, toolLimits.maxBet)) return null
      return { enabled: v.enabled, dailyAmount: v.dailyAmount, workMin: v.workMin, workMax: v.workMax, workCooldownMinutes: v.workCooldownMinutes, games: v.games, maxBet: v.maxBet }
    },
    profiles(value) {
      if (!isRecord(value) || !exactKeys(value, ['enabled', 'facets']) || typeof value.enabled !== 'boolean'
        || !Array.isArray(value.facets) || value.facets.length > toolLimits.facets) return null
      const facets: Facet[] = []
      for (const item of value.facets) {
        if (!isRecord(item) || !exactKeys(item, ['id', 'name', 'emoji', 'description', 'autoLevel'])) return null
        const name = text(item.name, toolLimits.facetName)
        const description = item.description === '' ? '' : text(item.description, toolLimits.facetDescription)
        if (!shortId(item.id) || facets.some(facet => facet.id === item.id) || !name || description === null
          || (item.emoji !== '' && !isUnicodeEmoji(item.emoji)) || (item.autoLevel !== null && !inRange(item.autoLevel, toolLimits.facetLevel))
          || facets.some(facet => facet.name.toLowerCase() === name.toLowerCase())) return null
        facets.push({ id: item.id, name, emoji: item.emoji as string, description, autoLevel: item.autoLevel as number | null })
      }
      return { enabled: value.enabled, facets }
    },
    verification(value) {
      if (!isRecord(value) || !exactKeys(value, ['why', 'success'])) return null
      const why = value.why === '' ? '' : text(value.why, toolLimits.verifyWhy)
      const success = value.success === '' ? '' : text(value.success, toolLimits.verifySuccess)
      return why === null || success === null ? null : { why, success }
    },
    birthdays(value) {
      if (!isRecord(value) || !exactKeys(value, ['enabled', 'channelId', 'roleId', 'message', 'color'])) return null
      const v = value
      const message = text(v.message, toolLimits.birthdayMessage)
      if (typeof v.enabled !== 'boolean' || !optionalId(v.channelId) || !optionalId(v.roleId) || !message
        || typeof v.color !== 'string' || !/^#[0-9a-f]{6}$/i.test(v.color)) return null
      if (v.enabled && !v.channelId) return null
      return { enabled: v.enabled, channelId: v.channelId, roleId: v.roleId, message, color: v.color.toLowerCase() }
    },
    timedRoles(value) {
      return isRecord(value) && exactKeys(value, ['enabled']) && typeof value.enabled === 'boolean' ? { enabled: value.enabled } : null
    },
    partners(value) {
      if (!isRecord(value) || !exactKeys(value, ['enabled', 'channelId', 'staffRoleId', 'title', 'message', 'color', 'image'])) return null
      const v = value
      const title = v.title === '' ? '' : text(v.title, toolLimits.partnerTitle)
      const message = text(v.message, toolLimits.partnerMessage)
      if (typeof v.enabled !== 'boolean' || !optionalId(v.channelId) || !optionalId(v.staffRoleId) || title === null || !message
        || typeof v.color !== 'string' || !/^#[0-9a-f]{6}$/i.test(v.color) || !imageLink(v.image)) return null
      if (v.enabled && !v.channelId) return null
      return { enabled: v.enabled, channelId: v.channelId, staffRoleId: v.staffRoleId, title, message, color: v.color.toLowerCase(), image: v.image }
    },
    chambers(value) {
      if (!isRecord(value) || !exactKeys(value, ['enabled', 'lobbyChannelId', 'categoryId', 'nameTemplate', 'userLimit'])) return null
      const v = value
      const nameTemplate = text(v.nameTemplate, toolLimits.chamberName)
      if (typeof v.enabled !== 'boolean' || !optionalId(v.lobbyChannelId) || !optionalId(v.categoryId) || !nameTemplate
        || !inRange(v.userLimit, toolLimits.userLimit)) return null
      if (v.enabled && (!v.lobbyChannelId || !v.categoryId)) return null
      return { enabled: v.enabled, lobbyChannelId: v.lobbyChannelId, categoryId: v.categoryId, nameTemplate, userLimit: v.userLimit }
    },
    starboard(value) {
      if (!isRecord(value) || !exactKeys(value, ['enabled', 'channelId', 'emoji', 'threshold', 'ignoredChannelIds'])) return null
      const v = value
      const ignoredChannelIds = idList(v.ignoredChannelIds, toolLimits.starIgnored)
      if (typeof v.enabled !== 'boolean' || !optionalId(v.channelId) || !isUnicodeEmoji(v.emoji) || !inRange(v.threshold, toolLimits.starThreshold)
        || !ignoredChannelIds) return null
      if (v.enabled && !v.channelId) return null
      if (v.channelId && ignoredChannelIds.includes(v.channelId)) return null
      return { enabled: v.enabled, channelId: v.channelId, emoji: v.emoji, threshold: v.threshold, ignoredChannelIds }
    },
    forms: parseForms,
    modCommands(value) {
      if (!isRecord(value) || !exactKeys(value, ['enabled']) || typeof value.enabled !== 'boolean') return null
      return { enabled: value.enabled }
    },
    reminders(value) {
      if (!isRecord(value) || !exactKeys(value, ['enabled', 'maxPerMember']) || typeof value.enabled !== 'boolean'
        || !inRange(value.maxPerMember, toolLimits.remindersPerMember)) return null
      return { enabled: value.enabled, maxPerMember: value.maxPerMember }
    },
    autoDelete(value) {
      if (!isRecord(value) || !exactKeys(value, ['rules']) || !Array.isArray(value.rules) || value.rules.length > toolLimits.autoDeleteRules) return null
      const rules: AutoDeleteRule[] = []
      for (const item of value.rules) {
        if (!isRecord(item) || !exactKeys(item, ['id', 'channelId', 'afterMinutes', 'keepPinned']) || !shortId(item.id)
          || !isSnowflake(item.channelId) || !inRange(item.afterMinutes, toolLimits.autoDeleteMinutes) || typeof item.keepPinned !== 'boolean'
          || rules.some(rule => rule.id === item.id || rule.channelId === item.channelId)) return null
        rules.push({ id: item.id, channelId: item.channelId, afterMinutes: item.afterMinutes, keepPinned: item.keepPinned })
      }
      return { rules }
    },
    staff(value) {
      if (!isRecord(value) || !exactKeys(value, ['managers']) || !Array.isArray(value.managers) || value.managers.length > toolLimits.managers) return null
      const managers: StaffManager[] = []
      for (const item of value.managers) {
        if (!isRecord(item) || !exactKeys(item, ['roleId', 'modules']) || !isSnowflake(item.roleId)) return null
        const modules = subset(item.modules, staffModules)
        if (!modules || !modules.length || managers.some(manager => manager.roleId === item.roleId)) return null
        managers.push({ roleId: item.roleId, modules: staffModules.filter(key => modules.includes(key)) })
      }
      return { managers }
    },
    antiNuke(value) {
      const keys = ['enabled', 'mode', 'logChannelId', 'threshold', 'windowSeconds', 'actions', 'trustedUserIds', 'trustedRoleIds']
      if (!isRecord(value) || !exactKeys(value, keys)) return null
      const v = value
      const actions = subset(v.actions, antiNukeActions)
      const trustedUserIds = idList(v.trustedUserIds, toolLimits.trusted)
      const trustedRoleIds = idList(v.trustedRoleIds, toolLimits.trusted)
      if (typeof v.enabled !== 'boolean' || (v.mode !== 'alert' && v.mode !== 'strip') || !optionalId(v.logChannelId)
        || !inRange(v.threshold, toolLimits.antiNukeThreshold) || !inRange(v.windowSeconds, toolLimits.antiNukeWindow) || !actions || !trustedUserIds || !trustedRoleIds) return null
      if (v.enabled && (!v.logChannelId || !actions.length)) return null
      return {
        enabled: v.enabled, mode: v.mode, logChannelId: v.logChannelId, threshold: v.threshold, windowSeconds: v.windowSeconds,
        actions: antiNukeActions.filter(action => actions.includes(action)), trustedUserIds, trustedRoleIds,
      }
    },
  }
}

// Which staff modules a member's roles open in the dashboard. Admins are handled separately.
export function managerModules(staff: StaffSettings, roleIds: readonly string[]): StaffModule[] {
  const granted = new Set<StaffModule>()
  for (const manager of staff.managers) if (roleIds.includes(manager.roleId)) for (const key of manager.modules) granted.add(key)
  return staffModules.filter(key => granted.has(key))
}

import { isSnowflake } from '../../types/discord'

// Wave 2 settings live in prism.guilds.settings_json next to the Wave 1 modules, one key per module.
// Tickets and Light (levels) also mirror their on/off switch into the existing ticketEnabled and
// xpEnabled / levelNotifications keys, so older dashboard views read the same state.

export const communityModules = ['tickets', 'levels', 'customCommands', 'autoresponders'] as const
export type CommunityModule = (typeof communityModules)[number]

export const communityLimits = {
  ticketTitle: 100, ticketMessage: 1000, buttonLabel: 40, transcriptDays: [7, 365] as const,
  xp: [1, 200] as const, voiceXp: [1, 30] as const, cooldownSeconds: [30, 3600] as const, ignored: 25, rewards: 10, rewardLevel: [1, 200] as const,
  commands: 10, commandName: 32, commandDescription: 100, response: 1000,
  autoresponders: 20, trigger: 100, triggerCooldown: [0, 3600] as const, triggerChannels: 25,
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
}

export type LevelReward = { level: number; roleId: string }
export type LevelSettings = {
  enabled: boolean; announce: boolean; announceChannelId: string | null; minXp: number; maxXp: number; cooldownSeconds: number
  ignoredChannelIds: string[]; ignoredRoleIds: string[]; rewards: LevelReward[]; keepRewards: boolean
  voiceEnabled: boolean; voiceXpPerMinute: number
}

export type CustomCommand = { name: string; description: string; response: string; private: boolean; roleId: string | null }
export const triggerMatches = ['exact', 'contains', 'starts'] as const
export type TriggerMatch = (typeof triggerMatches)[number]
export type Autoresponder = {
  id: string; trigger: string; match: TriggerMatch; response: string; roleId: string | null; cooldownSeconds: number; channelIds: string[]
}

export type CommunitySettings = {
  tickets: TicketSettings; levels: LevelSettings; customCommands: CustomCommand[]; autoresponders: Autoresponder[]
}

export function defaultCommunity(): CommunitySettings {
  return {
    tickets: {
      enabled: false, categoryId: null, staffRoleId: null, logChannelId: null,
      title: 'Need help?', message: 'Press the button to open a private ticket with the staff team.', buttonLabel: 'Open a ticket',
      transcripts: true, transcriptDays: 30, deleteOnClose: false, panelChannelId: null, panelMessageId: null,
    },
    levels: {
      enabled: false, announce: false, announceChannelId: null, minXp: 15, maxXp: 25, cooldownSeconds: 60,
      ignoredChannelIds: [], ignoredRoleIds: [], rewards: [], keepRewards: true, voiceEnabled: false, voiceXpPerMinute: 5,
    },
    customCommands: [],
    autoresponders: [],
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

const ticketKeys = ['enabled', 'categoryId', 'staffRoleId', 'logChannelId', 'title', 'message', 'buttonLabel', 'transcripts',
  'transcriptDays', 'deleteOnClose', 'panelChannelId', 'panelMessageId'] as const
const previousLevelKeys = ['enabled', 'announce', 'announceChannelId', 'minXp', 'maxXp', 'cooldownSeconds', 'ignoredChannelIds',
  'ignoredRoleIds', 'rewards', 'keepRewards'] as const
const levelKeys = [...previousLevelKeys, 'voiceEnabled', 'voiceXpPerMinute'] as const

export const commandNamePattern = /^[a-z0-9_-]{1,32}$/
// Names Prism already uses for its own commands. A custom command may not shadow them.
export const reservedCommandNames = ['help', 'ping', 'prism-status', 'neon-status', 'rank']

const parsers: { [K in CommunityModule]: (value: unknown) => CommunitySettings[K] | null } = {
  tickets(value) {
    if (!isRecord(value) || !exactKeys(value, ticketKeys)) return null
    const v = value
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
    }
  },
  levels(value) {
    if (!isRecord(value)) return null
    const previous = exactKeys(value, previousLevelKeys)
    if (!previous && !exactKeys(value, levelKeys)) return null
    const v = previous ? { ...value, voiceEnabled: false, voiceXpPerMinute: 5 } : value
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
      voiceEnabled: v.voiceEnabled, voiceXpPerMinute: v.voiceXpPerMinute,
    }
  },
  customCommands(value) {
    if (!Array.isArray(value) || value.length > communityLimits.commands) return null
    const commands: CustomCommand[] = []
    for (const item of value) {
      if (!isRecord(item) || !exactKeys(item, ['name', 'description', 'response', 'private', 'roleId'])) return null
      const name = typeof item.name === 'string' && commandNamePattern.test(item.name) ? item.name : null
      const description = text(item.description, communityLimits.commandDescription)
      const response = text(item.response, communityLimits.response)
      if (!name || reservedCommandNames.includes(name) || commands.some(command => command.name === name)
        || !description || !response || typeof item.private !== 'boolean' || !optionalId(item.roleId)) return null
      commands.push({ name, description, response, private: item.private, roleId: item.roleId })
    }
    return commands
  },
  autoresponders(value) {
    if (!Array.isArray(value) || value.length > communityLimits.autoresponders) return null
    const rules: Autoresponder[] = []
    for (const item of value) {
      if (!isRecord(item) || !exactKeys(item, ['id', 'trigger', 'match', 'response', 'roleId', 'cooldownSeconds', 'channelIds'])) return null
      const trigger = text(item.trigger, communityLimits.trigger)
      const response = typeof item.response === 'string' && item.response.trim() === '' ? '' : text(item.response, communityLimits.response)
      const channelIds = idList(item.channelIds, communityLimits.triggerChannels)
      if (typeof item.id !== 'string' || !/^[a-z0-9]{8}$/.test(item.id) || rules.some(rule => rule.id === item.id)
        || !trigger || response === null || !triggerMatches.includes(item.match as TriggerMatch) || !optionalId(item.roleId)
        || !inRange(item.cooldownSeconds, communityLimits.triggerCooldown) || !channelIds) return null
      // A rule must do something: reply, give a role, or both.
      if (!response && !item.roleId) return null
      if (rules.some(rule => rule.trigger.toLowerCase() === trigger.toLowerCase() && rule.match === item.match)) return null
      rules.push({ id: item.id, trigger, match: item.match as TriggerMatch, response, roleId: item.roleId, cooldownSeconds: item.cooldownSeconds, channelIds })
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
  }
}

// Keys written next to a module so the older settings view stays in sync.
export function mirroredKeys(change: CommunityChange): Record<string, unknown> {
  if (change.module === 'tickets') return { ticketEnabled: change.settings.enabled }
  if (change.module === 'levels') return { xpEnabled: change.settings.enabled, levelNotifications: change.settings.announce }
  return {}
}

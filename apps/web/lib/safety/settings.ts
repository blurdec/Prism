import { isSnowflake } from '../../types/discord'

// Wave 1 safety settings live in the existing prism.guilds.settings_json, one top-level key per module,
// so each module saves without overwriting the others. Every parser rejects unknown or out-of-range input.

export const safetyModules = ['serverLogs', 'joinRoles', 'immunityRoles', 'raidProtection', 'warnEscalation'] as const
export type SafetyModule = typeof safetyModules[number]

export const logEventGroups = ['messages', 'members', 'roles', 'channels', 'voice'] as const
const previousLogEventGroups = ['messages', 'members', 'roles', 'channels'] as const
export type LogEventGroup = typeof logEventGroups[number]

export type ServerLogs = {
  channelId: string | null
  events: Record<LogEventGroup, boolean>
  ignoredChannelIds: string[]
  ignoredRoleIds: string[]
  retentionDays: number
}

export type JoinRoles = {
  enabled: boolean
  roleIds: string[]
  delayMinutes: number
  includeBots: boolean
  holdFlagged: boolean
  // Nickname given on join, such as "୨୧ ˚₊ {name}". Empty: leave nicknames alone.
  nickname: string
}

/** The nickname a template gives a member, cut to Discord's 32 characters. */
export function joinNickname(template: string, name: string) {
  return template.replaceAll('{name}', name).trim().slice(0, 32).replace(/[\uD800-\uDBFF]$/, '')
}

export type ImmunityRoles = { roleIds: string[] }

export const raidActions = ['log', 'timeout', 'kick', 'ban'] as const
export type RaidAction = typeof raidActions[number]

export type RaidProtection = {
  enabled: boolean
  threshold: number
  action: RaidAction
  timeoutMinutes: number
  minAccountAgeDays: number
  burstJoins: number
  burstSeconds: number
  autoLockdown: boolean
  lockdownMinutes: number
}

// When a member reaches exactly `warnings` warnings inside `windowDays`, Prism applies `action` once.
export const escalationActions = ['timeout', 'kick', 'ban'] as const
export type EscalationAction = typeof escalationActions[number]
export type WarnEscalation = {
  enabled: boolean
  warnings: number
  windowDays: number
  action: EscalationAction
  timeoutMinutes: number
}

export type SafetySettings = {
  serverLogs: ServerLogs
  joinRoles: JoinRoles
  immunityRoles: ImmunityRoles
  raidProtection: RaidProtection
  warnEscalation: WarnEscalation
}

export const safetyLimits = {
  ignoredChannels: 25,
  ignoredRoles: 25,
  joinRoles: 5,
  immunityRoles: 20,
  retentionDays: [1, 90],
  delayMinutes: [0, 60],
  threshold: [10, 100],
  timeoutMinutes: [1, 40_320],
  minAccountAgeDays: [0, 90],
  burstJoins: [3, 50],
  burstSeconds: [10, 300],
  lockdownMinutes: [15, 1_440],
  warnings: [2, 10],
  windowDays: [1, 90],
} as const

export function defaultSafety(): SafetySettings {
  return {
    serverLogs: {
      channelId: null, events: { messages: false, members: false, roles: false, channels: false, voice: false },
      ignoredChannelIds: [], ignoredRoleIds: [], retentionDays: 30,
    },
    joinRoles: { enabled: false, roleIds: [], delayMinutes: 0, includeBots: false, holdFlagged: true, nickname: '' },
    immunityRoles: { roleIds: [] },
    raidProtection: {
      enabled: false, threshold: 70, action: 'log', timeoutMinutes: 60, minAccountAgeDays: 7,
      burstJoins: 10, burstSeconds: 60, autoLockdown: false, lockdownMinutes: 60,
    },
    warnEscalation: { enabled: false, warnings: 3, windowDays: 30, action: 'timeout', timeoutMinutes: 60 },
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
}

function inRange(value: unknown, [min, max]: readonly [number, number]): value is number {
  return typeof value === 'number' && Number.isInteger(value) && value >= min && value <= max
}

function idList(value: unknown, limit: number): string[] | null {
  if (!Array.isArray(value) || value.length > limit || !value.every(isSnowflake)) return null
  const unique = [...new Set(value)]
  return unique.length === value.length ? unique : null
}

function exactKeys(value: Record<string, unknown>, keys: readonly string[]) {
  const present = Object.keys(value)
  return present.length === keys.length && present.every(key => keys.includes(key))
}

const parsers: { [K in SafetyModule]: (value: unknown) => SafetySettings[K] | null } = {
  serverLogs(value) {
    if (!isRecord(value) || !exactKeys(value, ['channelId', 'events', 'ignoredChannelIds', 'ignoredRoleIds', 'retentionDays'])) return null
    const { channelId, retentionDays } = value
    if (channelId !== null && !isSnowflake(channelId)) return null
    // Logs saved before voice logging existed have four groups; voice starts off for them.
    const events = isRecord(value.events) && exactKeys(value.events, previousLogEventGroups) ? { ...value.events, voice: false } : value.events
    if (!isRecord(events) || !exactKeys(events, logEventGroups) || !logEventGroups.every(key => typeof events[key] === 'boolean')) return null
    const ignoredChannelIds = idList(value.ignoredChannelIds, safetyLimits.ignoredChannels)
    const ignoredRoleIds = idList(value.ignoredRoleIds, safetyLimits.ignoredRoles)
    if (!ignoredChannelIds || !ignoredRoleIds || !inRange(retentionDays, safetyLimits.retentionDays)) return null
    const flags = Object.fromEntries(logEventGroups.map(key => [key, events[key] as boolean])) as Record<LogEventGroup, boolean>
    // A log with events selected must have somewhere to go.
    if (channelId === null && Object.values(flags).some(Boolean)) return null
    return { channelId, events: flags, ignoredChannelIds, ignoredRoleIds, retentionDays }
  },
  joinRoles(value) {
    const keys = ['enabled', 'roleIds', 'delayMinutes', 'includeBots', 'holdFlagged']
    if (!isRecord(value)) return null
    const previous = exactKeys(value, keys)
    if (!previous && !exactKeys(value, [...keys, 'nickname'])) return null
    const roleIds = idList(value.roleIds, safetyLimits.joinRoles)
    const { enabled, delayMinutes, includeBots, holdFlagged } = value
    const nickname = previous ? '' : value.nickname
    if (typeof nickname !== 'string' || nickname.length > 64 || (nickname.trim() !== '' && !nickname.includes('{name}'))
      || /[\u0000-\u001f\u007f]/.test(nickname)) return null
    if (!roleIds || typeof enabled !== 'boolean' || typeof includeBots !== 'boolean' || typeof holdFlagged !== 'boolean'
      || !inRange(delayMinutes, safetyLimits.delayMinutes) || (enabled && !roleIds.length)) return null
    return { enabled, roleIds, delayMinutes, includeBots, holdFlagged, nickname: nickname.trim() }
  },
  immunityRoles(value) {
    if (!isRecord(value) || !exactKeys(value, ['roleIds'])) return null
    const roleIds = idList(value.roleIds, safetyLimits.immunityRoles)
    return roleIds ? { roleIds } : null
  },
  raidProtection(value) {
    const keys = ['enabled', 'threshold', 'action', 'timeoutMinutes', 'minAccountAgeDays', 'burstJoins', 'burstSeconds', 'autoLockdown', 'lockdownMinutes']
    if (!isRecord(value) || !exactKeys(value, keys)) return null
    const { enabled, threshold, action, timeoutMinutes, minAccountAgeDays, burstJoins, burstSeconds, autoLockdown, lockdownMinutes } = value
    if (typeof enabled !== 'boolean' || typeof autoLockdown !== 'boolean' || !raidActions.includes(action as RaidAction)
      || !inRange(threshold, safetyLimits.threshold) || !inRange(timeoutMinutes, safetyLimits.timeoutMinutes)
      || !inRange(minAccountAgeDays, safetyLimits.minAccountAgeDays) || !inRange(burstJoins, safetyLimits.burstJoins)
      || !inRange(burstSeconds, safetyLimits.burstSeconds) || !inRange(lockdownMinutes, safetyLimits.lockdownMinutes)) return null
    return {
      enabled, threshold, action: action as RaidAction, timeoutMinutes, minAccountAgeDays, burstJoins, burstSeconds, autoLockdown, lockdownMinutes,
    }
  },
  warnEscalation(value) {
    if (!isRecord(value) || !exactKeys(value, ['enabled', 'warnings', 'windowDays', 'action', 'timeoutMinutes'])) return null
    const { enabled, warnings, windowDays, action, timeoutMinutes } = value
    if (typeof enabled !== 'boolean' || !escalationActions.includes(action as EscalationAction) || !inRange(warnings, safetyLimits.warnings)
      || !inRange(windowDays, safetyLimits.windowDays) || !inRange(timeoutMinutes, safetyLimits.timeoutMinutes)) return null
    return { enabled, warnings, windowDays, action: action as EscalationAction, timeoutMinutes }
  },
}

const rangeLabels: Partial<Record<keyof typeof safetyLimits, string>> = {
  retentionDays: 'Keep log records for', delayMinutes: 'Delay', threshold: 'Risk score', timeoutMinutes: 'Timeout length',
  minAccountAgeDays: 'Minimum account age', burstJoins: 'Join burst', burstSeconds: 'Join burst window', lockdownMinutes: 'Lockdown length',
  warnings: 'Warnings', windowDays: 'Within (days)',
}
const rangeFields: Record<SafetyModule, (keyof typeof safetyLimits)[]> = {
  serverLogs: ['retentionDays'], joinRoles: ['delayMinutes'], immunityRoles: [],
  raidProtection: ['threshold', 'timeoutMinutes', 'minAccountAgeDays', 'burstJoins', 'burstSeconds', 'lockdownMinutes'],
  warnEscalation: ['warnings', 'windowDays', 'timeoutMinutes'],
}
const listLimits: Partial<Record<SafetyModule, [string, keyof typeof safetyLimits, string][]>> = {
  serverLogs: [['ignoredChannelIds', 'ignoredChannels', 'ignored channels'], ['ignoredRoleIds', 'ignoredRoles', 'ignored roles']],
  joinRoles: [['roleIds', 'joinRoles', 'roles to give']],
  immunityRoles: [['roleIds', 'immunityRoles', 'protected roles']],
}

/** Why a change was rejected, in words a server admin can act on. Used for the 400 answer of the safety route. */
export function safetyProblem(value: unknown): string {
  const reload = 'Prism couldn’t read these settings. Reload the page and try again.'
  if (!isRecord(value) || !isSafetyModule(value.module) || !isRecord(value.settings)) return reload
  const name = value.module
  const settings = value.settings
  for (const field of rangeFields[name]) {
    const range = safetyLimits[field] as readonly [number, number]
    if (field in settings && !inRange(settings[field], range))
      return `${rangeLabels[field] ?? field} must be a whole number from ${range[0].toLocaleString('en')} to ${range[1].toLocaleString('en')}.`
  }
  for (const [key, limit, label] of listLimits[name] ?? []) {
    const list = settings[key]
    if (Array.isArray(list) && list.length > (safetyLimits[limit] as number)) return `Choose up to ${safetyLimits[limit]} ${label}.`
  }
  if (name === 'joinRoles' && settings.enabled === true && Array.isArray(settings.roleIds) && !settings.roleIds.length)
    return 'Choose at least one role to give, or turn off Give roles when a member joins.'
  if (name === 'serverLogs' && settings.channelId === null && isRecord(settings.events) && Object.values(settings.events).some(Boolean))
    return 'Choose a log channel for the events you turned on, or turn those events off.'
  return reload
}

export function isSafetyModule(value: unknown): value is SafetyModule {
  return safetyModules.includes(value as SafetyModule)
}

export function parseSafetyChange(value: unknown): { module: SafetyModule; settings: SafetySettings[SafetyModule] } | null {
  if (!isRecord(value) || !exactKeys(value, ['module', 'settings']) || !isSafetyModule(value.module)) return null
  const settings = parsers[value.module](value.settings)
  return settings ? { module: value.module, settings } : null
}

// Reading is lenient: a stored module that fails validation falls back to its default instead of breaking the page.
export function readSafety(value: unknown): SafetySettings {
  const defaults = defaultSafety()
  if (!isRecord(value)) return defaults
  return {
    serverLogs: parsers.serverLogs(value.serverLogs) ?? defaults.serverLogs,
    joinRoles: parsers.joinRoles(value.joinRoles) ?? defaults.joinRoles,
    immunityRoles: parsers.immunityRoles(value.immunityRoles) ?? defaults.immunityRoles,
    raidProtection: parsers.raidProtection(value.raidProtection) ?? defaults.raidProtection,
    warnEscalation: parsers.warnEscalation(value.warnEscalation) ?? defaults.warnEscalation,
  }
}

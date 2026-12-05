import { communityModules, isCommunityModule, parseCommunityChange, type CommunityModule } from '../community/settings'
import { isSafetyModule, parseSafetyChange, safetyModules, type SafetyModule } from '../safety/settings'
import { parseGreeting, type Greeting } from '../greetings/template'
import { isSnowflake } from '../../types/discord'
import { notificationAccountLimit, sourceId, type NotificationPlatform } from '../notifications/platforms'
import { isTwitchLogin, parseDiscordMessageTemplate, type NotificationTemplate } from '../notifications/template'

// Backup of the settings Prism keeps in prism.guilds.settings_json. Every module goes through the same parser the
// dashboard uses, so a backup never holds anything a save could not. No tokens, keys or member data live there.
// Welcome, goodbye and welcome-DM messages (prism_greetings.rules) travel as the "greetings" entry. Live alert accounts
// (prism_notifications) travel as "liveAlerts" and are always restored paused: turning one on in Live alerts sets up its
// platform subscription and checks the channel again. AutoMod rules live in Discord itself and are not included.
export const backupFormat = 'prism-settings'
export const backupVersion = 1
export const backupMaxBytes = 256 * 1024
type ModuleName = SafetyModule | CommunityModule | 'greetings' | 'liveAlerts'
const greetingsModule = 'greetings'
const liveAlertsModule = 'liveAlerts'

/** One live alert account. Twitch keeps its numeric broadcaster ID (public), the other platforms have none. */
export type LiveAlertBackup = {
  platform: NotificationPlatform; source: string; channelId: string; template: NotificationTemplate; uploads: boolean; broadcasterId: string | null
}
const liveAlertKeys = ['platform', 'source', 'channelId', 'template', 'uploads', 'broadcasterId']

function parseLiveAlert(value: unknown): LiveAlertBackup | null {
  if (!isRecord(value) || Object.keys(value).length !== liveAlertKeys.length || !liveAlertKeys.every(key => key in value)) return null
  const { platform, channelId, uploads, broadcasterId } = value
  const template = parseDiscordMessageTemplate(value.template)
  if (!isSnowflake(channelId) || !template || typeof uploads !== 'boolean') return null
  if (platform === 'twitch') {
    if (!isTwitchLogin(value.source) || typeof broadcasterId !== 'string' || !/^[0-9]{1,30}$/.test(broadcasterId) || uploads) return null
    return { platform, source: value.source.toLowerCase(), channelId, template, uploads, broadcasterId }
  }
  if (platform !== 'youtube' && platform !== 'tiktok') return null
  const source = sourceId(platform, value.source)
  if (!source || broadcasterId !== null || (uploads && platform !== 'youtube')) return null
  return { platform, source, channelId, template, uploads, broadcasterId: null }
}

/** Every account must parse, appear once, and each platform stays within its account limit. */
export function parseLiveAlertsBackup(value: unknown): LiveAlertBackup[] | null {
  if (!Array.isArray(value) || value.length < 1 || value.length > notificationAccountLimit * 3) return null
  const alerts = value.map(parseLiveAlert)
  if (alerts.some(alert => !alert)) return null
  const valid = alerts as LiveAlertBackup[]
  const keys = new Set(valid.map(alert => alert.platform + ':' + alert.source))
  const broadcasters = valid.filter(alert => alert.broadcasterId).map(alert => alert.broadcasterId)
  const tooMany = (['twitch', 'youtube', 'tiktok'] as const).some(platform => valid.filter(alert => alert.platform === platform).length > notificationAccountLimit)
  return keys.size === valid.length && new Set(broadcasters).size === broadcasters.length && !tooMany ? valid : null
}

/** Every message must parse, and each kind may appear once. */
export function parseGreetingsBackup(value: unknown): Greeting[] | null {
  if (!Array.isArray(value) || value.length < 1 || value.length > 3) return null
  const rules = value.map(parseGreeting)
  if (rules.some(rule => !rule)) return null
  const kinds = new Set(rules.map(rule => rule!.kind))
  return kinds.size === rules.length ? rules as Greeting[] : null
}
export type Backup = { format: typeof backupFormat; version: typeof backupVersion; exportedAt: string; guildId: string; modules: Partial<Record<ModuleName, unknown>> }

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
}

function parseModule(name: string, settings: unknown) {
  if (name === greetingsModule) return parseGreetingsBackup(settings)
  if (name === liveAlertsModule) return parseLiveAlertsBackup(settings)
  if (isSafetyModule(name)) return parseSafetyChange({ module: name, settings })?.settings ?? null
  if (isCommunityModule(name)) return parseCommunityChange({ module: name, settings })?.settings ?? null
  return null
}

/** Only modules that are stored and still valid go into the file; defaults are never written out. */
export function buildBackup(guildId: string, stored: unknown, now = new Date(), greetings: unknown[] = [], liveAlerts: unknown[] = []): Backup {
  const modules: Backup['modules'] = {}
  if (isRecord(stored)) for (const name of [...safetyModules, ...communityModules]) {
    if (!(name in stored)) continue
    const settings = parseModule(name, stored[name])
    if (settings) modules[name] = settings
  }
  const valid = greetings.filter(rule => parseGreeting(rule))
  const messages = valid.length ? parseGreetingsBackup(valid) : null
  if (messages) modules.greetings = messages
  const accounts = liveAlerts.map(parseLiveAlert).filter((alert): alert is LiveAlertBackup => !!alert)
  const alerts = accounts.length ? parseLiveAlertsBackup(accounts) : null
  if (alerts) modules.liveAlerts = alerts
  return { format: backupFormat, version: backupVersion, exportedAt: now.toISOString(), guildId, modules }
}

// Keys holding message or user IDs: they are not roles or channels, so they are not checked against this server.
const messageKeys = new Set(['panelMessageId', 'trustedUserIds'])

function referencedIds(value: unknown, key = '', found: string[] = []): string[] {
  if (Array.isArray(value)) for (const item of value) referencedIds(item, key, found)
  else if (isRecord(value)) for (const [child, item] of Object.entries(value)) referencedIds(item, child, found)
  else if (isSnowflake(value) && !messageKeys.has(key)) found.push(value)
  return found
}

export type RestorePlan = { apply: Partial<Record<ModuleName, unknown>>; skipped: { module: string; reason: string }[] }

/**
 * Decides what a backup may restore into this server: each module must pass its parser, and every role or channel it
 * names must exist here. A module that fails either check is skipped and reported, never partly applied.
 */
export function planRestore(backup: unknown, guildId: string, known: ReadonlySet<string>): RestorePlan | null {
  if (!isRecord(backup) || backup.format !== backupFormat || backup.version !== backupVersion || !isRecord(backup.modules)) return null
  const sameServer = backup.guildId === guildId
  const plan: RestorePlan = { apply: {}, skipped: [] }
  for (const [name, raw] of Object.entries(backup.modules)) {
    if (name !== greetingsModule && name !== liveAlertsModule && !isSafetyModule(name) && !isCommunityModule(name)) { plan.skipped.push({ module: name, reason: 'Unknown module.' }); continue }
    let settings: unknown = parseModule(name, raw)
    if (!settings) { plan.skipped.push({ module: name, reason: 'The settings are invalid or out of range.' }); continue }
    // A ticket panel message from another server cannot be edited here; Prism posts a new one when tickets are saved.
    if (name === 'tickets' && !sameServer) settings = { ...(settings as object), panelChannelId: null, panelMessageId: null }
    // Form panels likewise: publish them again in the new server.
    if (name === 'forms' && !sameServer) settings = { forms: (settings as { forms: object[] }).forms.map(form => ({ ...form, panelChannelId: null, panelMessageId: null })) }
    // Live alert sources and Twitch broadcaster IDs can look like Discord IDs; only the channels belong to this server.
    const missing = (name === liveAlertsModule ? (settings as LiveAlertBackup[]).map(alert => alert.channelId) : referencedIds(settings)).filter(id => !known.has(id))
    if (missing.length) { plan.skipped.push({ module: name, reason: `Uses ${missing.length} role or channel ID${missing.length === 1 ? '' : 's'} that this server does not have.` }); continue }
    plan.apply[name] = settings
  }
  return plan
}

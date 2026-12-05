import { communityModules, isCommunityModule, parseCommunityChange, type CommunityModule } from '../community/settings'
import { isSafetyModule, parseSafetyChange, safetyModules, type SafetyModule } from '../safety/settings'
import { isSnowflake } from '../../types/discord'

// Backup of the settings Prism keeps in prism.guilds.settings_json. Every module goes through the same parser the
// dashboard uses, so a backup never holds anything a save could not. No tokens, keys or member data live there.
// Welcome messages, live alerts and AutoMod rules are stored elsewhere and are not part of this file yet.
export const backupFormat = 'prism-settings'
export const backupVersion = 1
export const backupMaxBytes = 256 * 1024
type ModuleName = SafetyModule | CommunityModule
export type Backup = { format: typeof backupFormat; version: typeof backupVersion; exportedAt: string; guildId: string; modules: Partial<Record<ModuleName, unknown>> }

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
}

function parseModule(name: string, settings: unknown) {
  if (isSafetyModule(name)) return parseSafetyChange({ module: name, settings })?.settings ?? null
  if (isCommunityModule(name)) return parseCommunityChange({ module: name, settings })?.settings ?? null
  return null
}

/** Only modules that are stored and still valid go into the file; defaults are never written out. */
export function buildBackup(guildId: string, stored: unknown, now = new Date()): Backup {
  const modules: Backup['modules'] = {}
  if (isRecord(stored)) for (const name of [...safetyModules, ...communityModules]) {
    if (!(name in stored)) continue
    const settings = parseModule(name, stored[name])
    if (settings) modules[name] = settings
  }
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
    if (!isSafetyModule(name) && !isCommunityModule(name)) { plan.skipped.push({ module: name, reason: 'Unknown module.' }); continue }
    let settings: unknown = parseModule(name, raw)
    if (!settings) { plan.skipped.push({ module: name, reason: 'The settings are invalid or out of range.' }); continue }
    // A ticket panel message from another server cannot be edited here; Prism posts a new one when tickets are saved.
    if (name === 'tickets' && !sameServer) settings = { ...(settings as object), panelChannelId: null, panelMessageId: null }
    const missing = referencedIds(settings).filter(id => !known.has(id))
    if (missing.length) { plan.skipped.push({ module: name, reason: `Uses ${missing.length} role or channel ID${missing.length === 1 ? '' : 's'} that this server does not have.` }); continue }
    plan.apply[name] = settings
  }
  return plan
}

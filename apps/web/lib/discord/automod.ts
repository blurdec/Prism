import 'server-only'
import { discordFetch, type DiscordBotConfig } from '@/lib/notifications/discord'
import { isRecord } from '@/lib/notifications/template'
import { isSnowflake } from '@/types/discord'
import { autoModKinds, type AutoModChange, type AutoModKind, type AutoModRule } from '@/types/automod'
import { scamAllowList, scamKeywords, scamRegexPatterns, scamTimeouts } from '@/lib/safety/scam-patterns'

const policies = {
  content: { trigger: 3, name: 'Prism · Spam content' },
  mentions: { trigger: 5, name: 'Prism · Mention spam' },
  scam: { trigger: 1, name: 'Prism · Scam links' },
} as const
const scamMessage = 'Prism บล็อกข้อความนี้เพราะดูเหมือนลิงก์หลอกลวง (Nitro/Steam ปลอม) · Blocked: this looks like a scam link.'

type DiscordRule = {
  id: string
  name: unknown
  creator_id: unknown
  trigger_type: unknown
  enabled: boolean
  actions: Record<string, unknown>[]
  trigger_metadata: Record<string, unknown>
}

export class AutoModError extends Error {
  constructor(readonly status: number, message: string) {
    super(message)
  }
}

function validLimit(value: unknown): value is number {
  return typeof value === 'number' && Number.isInteger(value) && value >= 1 && value <= 50
}

export function parseAutoModChange(value: unknown): AutoModChange | null {
  if (!isRecord(value) || typeof value.enabled !== 'boolean') return null
  const plain = { mentionLimit: 5, detectRaids: false, alertChannelId: null, timeoutMinutes: 0 }
  if (value.kind === 'content') return { kind: 'content', enabled: value.enabled, ...plain }
  if (value.kind === 'scam') {
    const alert = value.alertChannelId === null || value.alertChannelId === undefined || value.alertChannelId === '' ? null : value.alertChannelId
    if ((alert !== null && !isSnowflake(alert)) || !(scamTimeouts as readonly unknown[]).includes(value.timeoutMinutes)) return null
    return { kind: 'scam', enabled: value.enabled, ...plain, alertChannelId: alert, timeoutMinutes: value.timeoutMinutes as number }
  }
  if (value.kind !== 'mentions' || !validLimit(value.mentionLimit) || typeof value.detectRaids !== 'boolean') return null
  return { kind: 'mentions', enabled: value.enabled, ...plain, mentionLimit: value.mentionLimit, detectRaids: value.detectRaids }
}

function parseRule(rule: unknown): DiscordRule {
  if (!isRecord(rule) || !isSnowflake(rule.id) || typeof rule.enabled !== 'boolean'
    || !Array.isArray(rule.actions) || !rule.actions.every(isRecord) || !isRecord(rule.trigger_metadata))
    throw new AutoModError(502, 'Discord returned an unexpected rule. Try refreshing.')
  return {
    id: rule.id, name: rule.name, creator_id: rule.creator_id, trigger_type: rule.trigger_type,
    enabled: rule.enabled, actions: rule.actions, trigger_metadata: rule.trigger_metadata,
  }
}

async function request(config: DiscordBotConfig, path: string, init?: RequestInit): Promise<unknown> {
  const response = await discordFetch(config, path, init)
  if (response.ok) return response.json()
  switch (response.status) {
    case 403:
    case 404:
      throw new AutoModError(403, 'Prism needs the Manage Server permission to manage AutoMod. Give Prism’s Discord role Manage Server (or add Prism to the server if it isn’t there), then refresh.')
    case 429:
      throw new AutoModError(429, 'Discord is limiting requests. Wait a moment and try again.')
    case 400:
    case 409:
      throw new AutoModError(409, 'Discord rejected this rule change. Refresh the rules and check Server Settings → AutoMod.')
    default:
      throw new AutoModError(502, 'Discord AutoMod is temporarily unavailable.')
  }
}

function isPrismRule(rule: DiscordRule, kind: AutoModKind, botId: string) {
  return rule.creator_id === botId && rule.name === policies[kind].name
}

function summarize(kind: AutoModKind, botId: string, rule?: DiscordRule): AutoModRule {
  const limit = rule?.trigger_metadata.mention_total_limit
  const alert = rule?.actions.find(action => action.type === 2)
  const timeout = rule?.actions.find(action => action.type === 3)
  const alertChannel = isRecord(alert?.metadata) && isSnowflake(alert.metadata.channel_id) ? alert.metadata.channel_id : null
  const seconds = isRecord(timeout?.metadata) && typeof timeout.metadata.duration_seconds === 'number' ? timeout.metadata.duration_seconds : 0
  return {
    kind,
    source: rule ? (isPrismRule(rule, kind, botId) ? 'prism' : 'discord') : 'none',
    enabled: rule?.enabled ?? false,
    blocks: rule?.actions.some(action => action.type === 1) ?? false,
    mentionLimit: validLimit(limit) ? limit : 5,
    detectRaids: kind === 'mentions' && (!rule || rule.trigger_metadata.mention_raid_protection_enabled === true),
    alertChannelId: kind === 'scam' ? alertChannel : null,
    timeoutMinutes: kind === 'scam' ? Math.round(seconds / 60) : 0,
  }
}

async function list(config: DiscordBotConfig, path: string) {
  const items = await request(config, path)
  if (!Array.isArray(items)) throw new AutoModError(502, 'Discord returned an unexpected rule list. Try refreshing.')
  // Spam and mention rules are one per server; keyword rules can be many, so only Prism's scam rule is read.
  return items.filter(rule => isRecord(rule) && (rule.trigger_type === 3 || rule.trigger_type === 5 || (rule.trigger_type === 1 && rule.name === policies.scam.name))).map(parseRule)
}

export async function readAutoMod(config: DiscordBotConfig, guildId: string) {
  const rules = await list(config, '/guilds/' + guildId + '/auto-moderation/rules')
  return autoModKinds.map(kind => summarize(kind, config.discordBotId, rules.find(rule => rule.trigger_type === policies[kind].trigger)))
}

export async function saveAutoMod(config: DiscordBotConfig, guildId: string, actorId: string, change: AutoModChange, exemptRoles: string[] = []) {
  const path = '/guilds/' + guildId + '/auto-moderation/rules'
  const policy = policies[change.kind]
  const rules = await list(config, path)
  const existing = rules.find(rule => rule.trigger_type === policy.trigger && (change.kind !== 'scam' || isPrismRule(rule, 'scam', config.discordBotId)))
  if (existing && !isPrismRule(existing, change.kind, config.discordBotId)) {
    throw new AutoModError(409, 'This filter already has a Discord rule. Manage it in Server Settings → AutoMod.')
  }
  if (!existing && !change.enabled) return summarize(change.kind, config.discordBotId)

  const changes: Record<string, unknown> = { enabled: change.enabled }
  if (change.kind === 'mentions') {
    changes.trigger_metadata = {
      mention_total_limit: change.mentionLimit,
      mention_raid_protection_enabled: change.detectRaids,
    }
  }

  if (change.kind === 'scam') {
    changes.trigger_metadata = { keyword_filter: [...scamKeywords], regex_patterns: [...scamRegexPatterns], allow_list: [...scamAllowList] }
    changes.actions = [
      { type: 1, metadata: { custom_message: scamMessage } },
      ...(change.alertChannelId ? [{ type: 2, metadata: { channel_id: change.alertChannelId } }] : []),
      ...(change.timeoutMinutes ? [{ type: 3, metadata: { duration_seconds: change.timeoutMinutes * 60 } }] : []),
    ]
  }
  if (!existing) {
    Object.assign(changes, { name: policy.name, trigger_type: policy.trigger, event_type: 1, actions: changes.actions ?? [{ type: 1 }], ...(exemptRoles.length && { exempt_roles: exemptRoles.slice(0, 20) }) })
  } else if (change.kind === 'scam') {
    // Actions and patterns were set above; keeping the pattern list current on every save.
  } else if (change.enabled && !existing.actions.some(action => action.type === 1)) {
    changes.actions = [...existing.actions, { type: 1 }]
  }

  const saved = await request(config, existing ? path + '/' + existing.id : path, {
    method: existing ? 'PATCH' : 'POST',
    headers: {
      'Content-Type': 'application/json',
      'X-Audit-Log-Reason': encodeURIComponent('Prism dashboard change by Discord user ' + actorId),
    },
    body: JSON.stringify(changes),
  })
  return summarize(change.kind, config.discordBotId, parseRule(saved))
}

// Keeps Prism-created AutoMod rules in step with the dashboard's protected roles. Rules created in
// Discord by someone else are left alone. Returns how many Prism rules were updated.
export async function syncAutoModExemptRoles(config: DiscordBotConfig, guildId: string, actorId: string, roleIds: string[]) {
  const path = '/guilds/' + guildId + '/auto-moderation/rules'
  const rules = await list(config, path)
  const owned = rules.filter(rule => autoModKinds.some(kind => rule.trigger_type === policies[kind].trigger && isPrismRule(rule, kind, config.discordBotId)))
  for (const rule of owned) {
    await request(config, path + '/' + rule.id, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', 'X-Audit-Log-Reason': encodeURIComponent('Prism protected roles updated by Discord user ' + actorId) },
      body: JSON.stringify({ exempt_roles: roleIds.slice(0, 20) }),
    })
  }
  return owned.length
}

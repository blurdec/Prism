// Pure helpers for the member worker: rate windows, per-guild log forwarding gate, delayed follow-ups,
// and event payloads. Kept free of discord.js types so they can be tested without a Gateway connection.

export class RateWindows {
  readonly #windows = new Map<string, { count: number; expires: number }>()
  constructor(readonly limit: number, readonly windowMs = 60_000, readonly capacity = 1024) {}

  allow(key: string, now = Date.now()) {
    const current = this.#windows.get(key)
    if (current && current.expires > now) {
      if (current.count >= this.limit) return false
      current.count++
      return true
    }
    if (this.#windows.size >= this.capacity) {
      for (const [id, window] of this.#windows) if (window.expires <= now) this.#windows.delete(id)
      if (this.#windows.size >= this.capacity) return false
    }
    this.#windows.set(key, { count: 1, expires: now + this.windowMs })
    return true
  }
}

// The web relay answers each event with whether the guild wants message, role and channel logs.
// Until a guild has answered, the worker forwards one probe and then follows the answer for five minutes.
export class LogGate {
  readonly #guilds = new Map<string, { enabled: boolean; expires: number }>()
  constructor(readonly ttlMs = 5 * 60_000, readonly capacity = 10_000) {}

  shouldForward(guildId: string, now = Date.now()) {
    const known = this.#guilds.get(guildId)
    return !known || known.expires <= now || known.enabled
  }

  remember(guildId: string, enabled: boolean, now = Date.now()) {
    if (this.#guilds.size >= this.capacity && !this.#guilds.has(guildId)) {
      for (const [id, entry] of this.#guilds) if (entry.expires <= now) this.#guilds.delete(id)
      if (this.#guilds.size >= this.capacity) return
    }
    this.#guilds.set(guildId, { enabled, expires: now + this.ttlMs })
  }
}

export class FollowUps {
  readonly #timers = new Map<string, ReturnType<typeof setTimeout>>()
  constructor(readonly capacity = 2_000, readonly maxDelayMs = 60 * 60_000) {}

  get size() { return this.#timers.size }

  // Re-scheduling the same key replaces the earlier timer, so a retried join never doubles a follow-up.
  schedule(key: string, delayMs: number, run: () => void) {
    if (!Number.isFinite(delayMs) || delayMs < 0 || delayMs > this.maxDelayMs) return false
    const existing = this.#timers.get(key)
    if (existing) clearTimeout(existing)
    else if (this.#timers.size >= this.capacity) return false
    const timer = setTimeout(() => { this.#timers.delete(key); run() }, delayMs)
    timer.unref?.()
    this.#timers.set(key, timer)
    return true
  }

  clear() {
    for (const timer of this.#timers.values()) clearTimeout(timer)
    this.#timers.clear()
  }
}

export type TriggerRule = {
  id: string; trigger: string; match: 'exact' | 'contains' | 'starts' | 'ends'; cooldownSeconds: number; channelIds: string[]
  ignoredChannelIds: string[]; requiredRoleIds: string[]; ignoredRoleIds: string[]
}
export type MessageRules = {
  xpCooldownSeconds: number | null; triggers: TriggerRule[]; sticky?: { channelId: string; cooldownSeconds: number }[]
  autoReactChannelIds?: string[]; honeypotChannelId?: string
}
// Wave 3: what to forward for Chambers (voice), Starboard (reactions) and Anti-nuke (audit log entries).
export type FeatureRules = { lobbyChannelId: string | null; chambers: boolean; starEmoji: string | null; antiNuke: boolean }
export type RelayOutcome = {
  logEvents: boolean
  followUp?: { kind: 'autorole'; userId: string; delaySeconds: number }
  messages?: MessageRules
  features?: FeatureRules
}

const snowflake = (value: unknown): value is string => typeof value === 'string' && /^[1-9][0-9]{16,19}$/.test(value)

export function readMessageRules(value: unknown): MessageRules | undefined {
  if (value === null || typeof value !== 'object' || Array.isArray(value)) return undefined
  const { xpCooldownSeconds, triggers, sticky, autoReactChannelIds, honeypotChannelId } = value as Record<string, unknown>
  if (xpCooldownSeconds !== null && (typeof xpCooldownSeconds !== 'number' || !Number.isInteger(xpCooldownSeconds)
    || xpCooldownSeconds < 30 || xpCooldownSeconds > 3_600)) return undefined
  if (!Array.isArray(triggers) || triggers.length > 20) return undefined
  const rules: TriggerRule[] = []
  for (const item of triggers) {
    if (item === null || typeof item !== 'object') return undefined
    const { id, trigger, match, cooldownSeconds, channelIds } = item as Record<string, unknown>
    // Older dashboards send no conditions: treat them as empty lists.
    const list = (value: unknown, max: number) => value === undefined ? [] : Array.isArray(value) && value.length <= max && value.every(snowflake) ? value as string[] : null
    const ignoredChannelIds = list((item as Record<string, unknown>).ignoredChannelIds, 25)
    const requiredRoleIds = list((item as Record<string, unknown>).requiredRoleIds, 10)
    const ignoredRoleIds = list((item as Record<string, unknown>).ignoredRoleIds, 10)
    if (!ignoredChannelIds || !requiredRoleIds || !ignoredRoleIds) return undefined
    if (typeof id !== 'string' || !/^[a-z0-9]{8}$/.test(id) || typeof trigger !== 'string' || !trigger || trigger.length > 100
      || (match !== 'exact' && match !== 'contains' && match !== 'starts' && match !== 'ends') || typeof cooldownSeconds !== 'number'
      || !Number.isInteger(cooldownSeconds) || cooldownSeconds < 0 || cooldownSeconds > 3_600
      || !Array.isArray(channelIds) || channelIds.length > 25 || !channelIds.every(snowflake)) return undefined
    rules.push({ id, trigger, match, cooldownSeconds, channelIds, ignoredChannelIds, requiredRoleIds, ignoredRoleIds })
  }
  const stickies: NonNullable<MessageRules['sticky']> = []
  if (Array.isArray(sticky)) {
    for (const item of sticky.slice(0, 500)) {
      if (item === null || typeof item !== 'object') continue
      const { channelId, cooldownSeconds } = item as Record<string, unknown>
      if (snowflake(channelId) && typeof cooldownSeconds === 'number'
        && Number.isInteger(cooldownSeconds) && cooldownSeconds >= 60 && cooldownSeconds <= 3600) stickies.push({ channelId, cooldownSeconds })
    }
  }
  const autoReacts = Array.isArray(autoReactChannelIds) ? autoReactChannelIds.slice(0, 20).filter(snowflake) : []
  return {
    xpCooldownSeconds, triggers: rules, ...(stickies.length ? { sticky: stickies } : {}),
    ...(autoReacts.length ? { autoReactChannelIds: autoReacts } : {}), ...(snowflake(honeypotChannelId) ? { honeypotChannelId } : {}),
  }
}

export function readFeatureRules(value: unknown): FeatureRules | undefined {
  if (value === null || typeof value !== 'object' || Array.isArray(value)) return undefined
  const { lobbyChannelId, chambers, starEmoji, antiNuke } = value as Record<string, unknown>
  if ((lobbyChannelId !== null && !snowflake(lobbyChannelId)) || typeof chambers !== 'boolean' || typeof antiNuke !== 'boolean'
    || (starEmoji !== null && (typeof starEmoji !== 'string' || !/^[^\x00-\x7f]{1,8}$/.test(starEmoji)))) return undefined
  return { lobbyChannelId, chambers, starEmoji, antiNuke }
}

export function readOutcome(value: unknown): RelayOutcome | null {
  if (value === null || typeof value !== 'object' || Array.isArray(value)) return null
  const { logEvents, followUp, messages: rawMessages, features: rawFeatures } = value as Record<string, unknown>
  if (typeof logEvents !== 'boolean') return null
  const messages = readMessageRules(rawMessages)
  const features = readFeatureRules(rawFeatures)
  const base: RelayOutcome = { logEvents, ...(messages ? { messages } : {}), ...(features ? { features } : {}) }
  if (followUp === undefined || followUp === null || typeof followUp !== 'object') return base
  const { kind, userId, delaySeconds } = followUp as Record<string, unknown>
  return kind === 'autorole' && snowflake(userId)
    && typeof delaySeconds === 'number' && Number.isInteger(delaySeconds) && delaySeconds >= 0 && delaySeconds <= 3_600
    ? { ...base, followUp: { kind, userId, delaySeconds } } : base
}

// Trigger matching is case-insensitive and ignores surrounding whitespace. A thread counts as its parent channel,
// ignored channels and roles always win, and the first rule that fits is used. The dashboard checks the same again.
export function matchTrigger(rules: readonly TriggerRule[], content: string, channelId: string, parentId: string | null, roles: readonly string[] = []) {
  const text = content.trim().toLowerCase()
  if (!text) return undefined
  const inList = (list: readonly string[]) => list.includes(channelId) || (!!parentId && list.includes(parentId))
  return rules.find(rule => {
    if (rule.channelIds.length && !inList(rule.channelIds)) return false
    if (rule.ignoredChannelIds.length && inList(rule.ignoredChannelIds)) return false
    if (rule.requiredRoleIds.length && !roles.some(role => rule.requiredRoleIds.includes(role))) return false
    if (roles.some(role => rule.ignoredRoleIds.includes(role))) return false
    const trigger = rule.trigger.trim().toLowerCase()
    return rule.match === 'exact' ? text === trigger : rule.match === 'starts' ? text.startsWith(trigger)
      : rule.match === 'ends' ? text.endsWith(trigger) : text.includes(trigger)
  })
}

// Remembers each guild's message rules for five minutes. Until a guild has answered, one message is
// forwarded as a probe; after that only messages due for XP or matching a trigger are forwarded.
export class MessageGate {
  readonly #guilds = new Map<string, { rules: MessageRules; expires: number }>()
  readonly #cooldowns = new Map<string, number>()
  constructor(readonly ttlMs = 5 * 60_000, readonly capacity = 10_000) {}

  rules(guildId: string, now = Date.now()) {
    const known = this.#guilds.get(guildId)
    return known && known.expires > now ? known.rules : null
  }

  remember(guildId: string, rules: MessageRules, now = Date.now(), ttlMs = this.ttlMs) {
    if (this.#guilds.size >= this.capacity && !this.#guilds.has(guildId)) {
      for (const [id, entry] of this.#guilds) if (entry.expires <= now) this.#guilds.delete(id)
      if (this.#guilds.size >= this.capacity) return
    }
    this.#guilds.set(guildId, { rules, expires: now + ttlMs })
  }

  // True once per key per cooldown. The web relay checks the XP cooldown again in the database.
  ready(key: string, seconds: number, now = Date.now()) {
    const until = this.#cooldowns.get(key)
    if (until !== undefined && until > now) return false
    if (this.#cooldowns.size >= 50_000) for (const [id, expiry] of this.#cooldowns) if (expiry <= now) this.#cooldowns.delete(id)
    if (this.#cooldowns.size >= 50_000) return false
    this.#cooldowns.set(key, now + seconds * 1_000)
    return true
  }
}

export const maxForwardedText = 1_000

export function clipText(value: string | null | undefined) {
  if (value === null || value === undefined) return null
  return value.length > maxForwardedText ? value.slice(0, maxForwardedText).replace(/[\uD800-\uDBFF]$/, '') : value
}

export function roleChanges(before: readonly string[], after: readonly string[], guildId: string) {
  const previous = new Set(before)
  const current = new Set(after)
  return {
    added: after.filter(id => id !== guildId && !previous.has(id)),
    removed: before.filter(id => id !== guildId && !current.has(id)),
    roles: after.filter(id => id !== guildId),
  }
}

export function eventKey(...parts: (string | number)[]) {
  return parts.join(':').toLowerCase().replace(/[^a-z0-9:-]/g, '-').slice(0, 96)
}

// Remembers each guild's Wave 3 feature rules for five minutes. Until a guild has answered, one event is
// forwarded as a probe so the relay can reply with its rules.
export class FeatureGate {
  readonly #guilds = new Map<string, { rules: FeatureRules | null; expires: number }>()
  constructor(readonly ttlMs = 5 * 60_000, readonly capacity = 10_000) {}

  // undefined: unknown (forward a probe); null: probe in flight (hold); otherwise the rules.
  rules(guildId: string, now = Date.now()): FeatureRules | null | undefined {
    const known = this.#guilds.get(guildId)
    return known && known.expires > now ? known.rules : undefined
  }

  remember(guildId: string, rules: FeatureRules | null, now = Date.now(), ttlMs = this.ttlMs) {
    if (this.#guilds.size >= this.capacity && !this.#guilds.has(guildId)) {
      for (const [id, entry] of this.#guilds) if (entry.expires <= now) this.#guilds.delete(id)
      if (this.#guilds.size >= this.capacity) return
    }
    this.#guilds.set(guildId, { rules, expires: now + ttlMs })
  }
}

// Audit log actions Anti-nuke counts: channel delete, member kick, member ban, bot add, role delete, webhook create.
export const watchedAuditActions = new Set([12, 20, 22, 28, 32, 50])

// Whether a voice change matters: joining the Chambers lobby, or leaving a channel that is now empty.
export function voiceForward(rules: FeatureRules | null | undefined, joinedId: string | null, leftId: string | null, leftEmpty: boolean) {
  if (rules === undefined) return true
  if (rules === null || !rules.chambers) return false
  return (!!joinedId && joinedId === rules.lobbyChannelId) || (!!leftId && leftEmpty)
}

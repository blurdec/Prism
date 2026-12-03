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

export type RelayOutcome = { logEvents: boolean; followUp?: { kind: 'autorole'; userId: string; delaySeconds: number } }

export function readOutcome(value: unknown): RelayOutcome | null {
  if (value === null || typeof value !== 'object' || Array.isArray(value)) return null
  const { logEvents, followUp } = value as Record<string, unknown>
  if (typeof logEvents !== 'boolean') return null
  if (followUp === undefined) return { logEvents }
  if (followUp === null || typeof followUp !== 'object') return { logEvents }
  const { kind, userId, delaySeconds } = followUp as Record<string, unknown>
  return kind === 'autorole' && typeof userId === 'string' && /^[1-9][0-9]{16,19}$/.test(userId)
    && typeof delaySeconds === 'number' && Number.isInteger(delaySeconds) && delaySeconds >= 0 && delaySeconds <= 3_600
    ? { logEvents, followUp: { kind, userId, delaySeconds } } : { logEvents }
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

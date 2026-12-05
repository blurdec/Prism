import { createHash } from 'node:crypto'

// Per-viewer cache for the Discord identity lookup (/users/@me + /users/@me/guilds). Every dashboard page and API route
// needs it, so without a cache quick tab switching hits Discord's per-user rate limit. Keys are SHA-256 hashes of the
// access token: the raw token is never stored here.

export type IdentityFailure = { status: number; retryAfter: number | null }

export interface IdentityCacheOptions {
  freshMs?: number
  staleMs?: number
  maxEntries?: number
  now?: () => number
  /** Statuses that may fall back to a stale copy: 0 (timeout/network), 429 and 5xx. Never 401/403. */
  canServeStale?: (error: unknown) => boolean
  /** Errors that prove the cached identity is no longer valid (401): the entry is dropped. */
  invalidates?: (error: unknown) => boolean
}

type Entry<T> = { value: T; fetchedAt: number }

export function identityKey(accessToken: string) {
  return createHash('sha256').update(accessToken).digest('base64url')
}

export function createIdentityCache<T>(load: (accessToken: string) => Promise<T>, options: IdentityCacheOptions = {}) {
  const freshMs = options.freshMs ?? 120_000
  const staleMs = options.staleMs ?? 15 * 60_000
  const maxEntries = options.maxEntries ?? 500
  const now = options.now ?? Date.now
  const canServeStale = options.canServeStale ?? (() => false)
  const invalidates = options.invalidates ?? (() => false)
  const entries = new Map<string, Entry<T>>()
  const inFlight = new Map<string, Promise<T>>()

  function prune(at: number) {
    for (const [key, entry] of entries) if (at - entry.fetchedAt > staleMs) entries.delete(key)
    // Map keeps insertion order and set() below re-inserts on refresh, so the first keys are the oldest.
    while (entries.size >= maxEntries) entries.delete(entries.keys().next().value!)
  }

  async function read(accessToken: string): Promise<T> {
    const key = identityKey(accessToken)
    const cached = entries.get(key)
    const at = now()
    if (cached && at - cached.fetchedAt <= freshMs) return cached.value

    const pending = inFlight.get(key)
    if (pending) return pending

    const request = load(accessToken).then(value => {
      const fetchedAt = now()
      entries.delete(key)
      prune(fetchedAt)
      entries.set(key, { value, fetchedAt })
      return value
    }, (error: unknown) => {
      if (invalidates(error)) { entries.delete(key); throw error }
      const stale = entries.get(key)
      if (stale && now() - stale.fetchedAt <= staleMs && canServeStale(error)) return stale.value
      throw error
    }).finally(() => inFlight.delete(key))
    inFlight.set(key, request)
    return request
  }

  return {
    read,
    forget: (accessToken: string) => { entries.delete(identityKey(accessToken)) },
    clear: () => { entries.clear(); inFlight.clear() },
    get size() { return entries.size },
    /** For tests: confirm only hashed keys are held. */
    keys: () => [...entries.keys()],
  }
}

/** Seconds to wait from Retry-After (seconds or HTTP date) or Discord's X-RateLimit-Reset-After. Capped at 15 minutes. */
export function retryAfterSeconds(headers: Headers, nowMs = Date.now()): number | null {
  const cap = (seconds: number) => Number.isFinite(seconds) && seconds >= 0 ? Math.min(900, Math.max(1, Math.ceil(seconds))) : null
  const retry = headers.get('retry-after')?.trim()
  if (retry) {
    if (/^\d+(\.\d+)?$/.test(retry)) return cap(Number(retry))
    const date = Date.parse(retry)
    if (!Number.isNaN(date)) return cap((date - nowMs) / 1000)
  }
  const reset = headers.get('x-ratelimit-reset-after')?.trim()
  return reset && /^\d+(\.\d+)?$/.test(reset) ? cap(Number(reset)) : null
}

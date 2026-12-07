// Short-lived cache and retry for the bot's Discord reads (guild, roles, members, channels).
// Opening dashboard pages one after another made five bot reads per page with no reuse, so Discord's per-route
// limits (429) and 3 s timeouts turned into random "Could not reach Discord" errors. Reads are reused for a few
// seconds, concurrent reads of the same path share one request, and a 429, 5xx or timeout is retried once.

type Entry<T> = { value: T; at: number }

export interface ReadCacheOptions {
  ttlMs: number
  maxEntries?: number
  now?: () => number
}

export function createReadCache<T>(options: ReadCacheOptions) {
  const maxEntries = options.maxEntries ?? 1_000
  const now = options.now ?? Date.now
  const entries = new Map<string, Entry<T>>()
  const inFlight = new Map<string, Promise<T>>()

  async function read(key: string, load: () => Promise<T>): Promise<T> {
    if (options.ttlMs <= 0) return load()
    const cached = entries.get(key)
    if (cached && now() - cached.at <= options.ttlMs) return structuredClone(cached.value)

    const pending = inFlight.get(key)
    if (pending) return pending.then(value => structuredClone(value))

    const request = load().then(value => {
      entries.delete(key)
      while (entries.size >= maxEntries) entries.delete(entries.keys().next().value!)
      entries.set(key, { value, at: now() })
      return value
    }).finally(() => inFlight.delete(key))
    inFlight.set(key, request)
    return request.then(value => structuredClone(value))
  }

  return { read, clear: () => { entries.clear(); inFlight.clear() } }
}

export interface RetryOptions {
  /** Longest Retry-After (ms) worth waiting for inside one request; longer limits are returned to the caller. */
  maxWaitMs?: number
  /** Pause before retrying a 5xx or a timeout. */
  backoffMs?: number
  sleep?: (ms: number) => Promise<void>
}

const wait = (ms: number) => new Promise<void>(resolve => setTimeout(resolve, ms))

function retryAfterMs(response: Response) {
  const header = response.headers.get('retry-after') ?? response.headers.get('x-ratelimit-reset-after')
  const seconds = header && /^\d+(\.\d+)?$/.test(header.trim()) ? Number(header) : NaN
  return Number.isFinite(seconds) ? Math.ceil(seconds * 1000) : null
}

/** Sends a request and retries it once after a short 429, a 5xx or a network/timeout error. */
export async function withDiscordRetry(request: () => Promise<Response>, options: RetryOptions = {}): Promise<Response> {
  const maxWaitMs = options.maxWaitMs ?? 2_000
  const backoffMs = options.backoffMs ?? 400
  const sleep = options.sleep ?? wait

  let first: Response
  try {
    first = await request()
  } catch {
    await sleep(backoffMs)
    return request()
  }
  if (first.status === 429) {
    const delay = retryAfterMs(first)
    if (delay === null || delay > maxWaitMs) return first
    await sleep(delay)
    return request()
  }
  if (first.status >= 500) {
    await sleep(backoffMs)
    try { return await request() } catch { return first }
  }
  return first
}

// Client-side GET with a short automatic retry for the dashboard's load requests.
// Discord's per-route limits and brief outages made pages show "Could not reach Discord" until the admin pressed
// Try again, which then worked. Loads now retry by themselves a couple of times before an error is shown.
// Only for reads: never use this for a request that changes anything.

const retryable = new Set([429, 502, 503, 504])

export interface RetryGetOptions {
  attempts?: number
  backoffMs?: number
  /** Longest Retry-After worth waiting for before giving the error to the page. */
  maxWaitMs?: number
  sleep?: (ms: number, signal?: AbortSignal | null) => Promise<void>
  fetcher?: typeof fetch
}

function wait(ms: number, signal?: AbortSignal | null) {
  return new Promise<void>((resolve, reject) => {
    if (signal?.aborted) return reject(signal.reason)
    const timer = setTimeout(resolve, ms)
    signal?.addEventListener('abort', () => { clearTimeout(timer); reject(signal.reason) }, { once: true })
  })
}

function retryAfterMs(response: Response) {
  const header = response.headers.get('retry-after')
  const seconds = header && /^\d+(\.\d+)?$/.test(header.trim()) ? Number(header) : NaN
  return Number.isFinite(seconds) ? Math.ceil(seconds * 1000) : null
}

export async function retryGet(input: string, init: RequestInit = {}, options: RetryGetOptions = {}): Promise<Response> {
  const attempts = options.attempts ?? 3
  const backoffMs = options.backoffMs ?? 600
  const maxWaitMs = options.maxWaitMs ?? 5_000
  const sleep = options.sleep ?? wait
  const fetcher = options.fetcher ?? fetch
  if (init.method && init.method.toUpperCase() !== 'GET') throw new Error('retryGet is only for GET requests')

  for (let attempt = 1; ; attempt++) {
    const last = attempt >= attempts
    let response: Response
    try {
      response = await fetcher(input, init)
    } catch (error) {
      if (last || init.signal?.aborted) throw error
      await sleep(backoffMs * attempt, init.signal)
      continue
    }
    if (last || !retryable.has(response.status)) return response
    const delay = response.status === 429 ? retryAfterMs(response) ?? backoffMs * attempt : backoffMs * attempt
    if (delay > maxWaitMs) return response
    await response.body?.cancel().catch(() => {})
    await sleep(delay, init.signal)
  }
}

import { setTimeout as wait } from 'node:timers/promises'

const disconnected = new Set(['CONNECTION_CLOSED', 'CONNECTION_ENDED', 'CONNECTION_DESTROYED', 'ECONNRESET', 'EPIPE', 'ETIMEDOUT', 'CONNECT_TIMEOUT', 'QUERY_TIMEOUT', 'QUEUE_TIMEOUT', '57P01', '57P02', '57P03', '08006'])

// Retire one broken generation even if multiple queries discover it together.
// Never replay an ambiguous claim or counter increment.
export function recoverablePool<T extends { end(options: { timeout: number }): Promise<unknown> }>(open: () => T, now = Date.now) {
  let active: T | undefined
  let stopped = false
  let lastUse = now()
  async function run<R>(operation: (pool: T) => Promise<R>, replaySafe = false): Promise<R> {
    for (let attempt = 0; ; attempt++) {
      if (stopped) throw new Error('Pool stopped')
      // Polling normally runs every 1.5 s. A long pause can leave a half-open
      // connection after sleep. Retire it before claiming work on wake.
      const current = now()
      if (active && current - lastUse >= 15_000) {
        void active.end({ timeout: 5 }).catch(() => {})
        active = undefined
      }
      lastUse = current
      const pool = active ??= open()
      try { return await operation(pool) }
      catch (error) {
        if (!disconnected.has(String((error as { code?: string } | null)?.code))) throw error
        if (active === pool) {
          active = undefined
          void pool.end({ timeout: 5 }).catch(() => {})
        }
        if (!replaySafe || attempt) throw error
        await wait(200)
      }
    }
  }
  return { run, async end() {
    stopped = true
    const pool = active
    active = undefined
    await pool?.end({ timeout: 5 })
  } }
}

// Members uses the website as its database relay. Keep the original event ID and body.
export async function relayEvent(post: () => Promise<Response>, delay = 300) {
  const response = await post().catch(() => null)
  if (response && response.status !== 502 && response.status !== 503) return response
  await response?.body?.cancel().catch(() => {})
  await wait(delay)
  return post().catch(() => null)
}

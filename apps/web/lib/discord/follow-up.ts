import { setTimeout as sleep } from 'node:timers/promises'
import type { InteractionTarget, MessageBody } from '../../types/discord'

class DiscordResponseError extends Error {
  constructor(status: number) {
    super(`Discord original response edit failed (HTTP ${status})`)
    this.name = `DiscordHttp${status}`
  }
}

async function retryAfterMs(response: Response): Promise<number> {
  const header = response.headers.get('retry-after') ?? response.headers.get('x-ratelimit-reset-after')
  const json: unknown = await response.json().catch(() => null)
  const bodyValue = typeof json === 'object' && json !== null && 'retry_after' in json ? json.retry_after : null
  const values = [header, bodyValue].flatMap(value =>
    (typeof value === 'number' || (typeof value === 'string' && value.trim() !== ''))
      && Number.isFinite(Number(value)) && Number(value) >= 0 ? [Number(value) * 1000] : [],
  )
  return values.length ? Math.ceil(Math.max(...values)) : 1000
}

export async function editOriginal(
  target: InteractionTarget,
  body: MessageBody,
  transport: { fetch: typeof globalThis.fetch; sleep: (ms: number) => Promise<unknown> } = {
    fetch: globalThis.fetch, sleep,
  },
): Promise<void> {
  const url = `https://discord.com/api/v10/webhooks/${target.applicationId}/${encodeURIComponent(target.token)}/messages/@original`
  const requestBody = JSON.stringify(body)
  const deadline = Math.min(Date.now() + 15_000, target.receivedAt + 15 * 60_000 - 5000)
  for (let attempt = 0; attempt < 3; attempt++) {
    const remaining = deadline - Date.now()
    if (remaining <= 0) throw new Error('Discord response retry budget exhausted')
    let response: Response | undefined
    let delay = 200 * (2 ** attempt)
    try {
      response = await transport.fetch(url, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: requestBody,
        cache: 'no-store',
        redirect: 'error',
        signal: AbortSignal.timeout(Math.min(4000, remaining)),
      })
    } catch {
      if (attempt === 2) throw new Error('Discord API unavailable')
    }
    if (response?.ok) {
      await response.body?.cancel().catch(() => {})
      return
    }
    if (response?.status === 429) {
      delay = await retryAfterMs(response)
    } else if (response) {
      await response.body?.cancel().catch(() => {})
      if (response.status < 500) throw new DiscordResponseError(response.status)
    }
    if (attempt === 2 || Date.now() + delay >= deadline) {
      if (response) throw new DiscordResponseError(response.status)
      throw new Error('Discord response retry budget exhausted')
    }
    await transport.sleep(delay)
  }
}

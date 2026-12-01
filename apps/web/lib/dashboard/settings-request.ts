import { isSnowflake } from '../../types/discord'

const maxBodyBytes = 2048
type SettingsRequestResult = { body: { guildId: string; changes: unknown } }
  | { error: 'invalid_request' | 'request_too_large' }

export async function readSettingsRequest(request: Request): Promise<SettingsRequestResult> {
  if (Number(request.headers.get('content-length')) > maxBodyBytes) return { error: 'request_too_large' }
  const reader = request.body?.getReader()
  if (!reader) return { error: 'invalid_request' }

  const decoder = new TextDecoder('utf-8', { fatal: true })
  let bytes = 0
  let body = ''
  try {
    while (true) {
      const { value, done } = await reader.read()
      if (done) break
      bytes += value.byteLength
      if (bytes > maxBodyBytes) return { error: 'request_too_large' }
      body += decoder.decode(value, { stream: true })
    }
    const parsed: unknown = JSON.parse(body + decoder.decode())
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed) || Object.keys(parsed).length !== 2
      || !('guildId' in parsed) || !isSnowflake(parsed.guildId) || !('changes' in parsed)) return { error: 'invalid_request' }
    return { body: { guildId: parsed.guildId, changes: parsed.changes } }
  } catch {
    return { error: 'invalid_request' }
  } finally {
    void reader.cancel().catch(() => {})
  }
}

export function createSettingsRateLimiter(limit: number, windowMs: number, capacity: number) {
  const sessions = new Map<string, { count: number; expires: number }>()

  return (key: string, now = Date.now()): number | null => {
    const existing = sessions.get(key)
    if (existing && existing.expires > now) {
      if (existing.count >= limit) return Math.ceil((existing.expires - now) / 1_000)
      existing.count++
      return null
    }

    if (sessions.size >= capacity) {
      let firstExpiry = now + windowMs
      for (const [id, session] of sessions) {
        if (session.expires <= now) sessions.delete(id)
        else firstExpiry = Math.min(firstExpiry, session.expires)
      }
      if (sessions.size >= capacity) return Math.ceil((firstExpiry - now) / 1_000)
    }

    sessions.set(key, { count: 1, expires: now + windowMs })
    return null
  }
}

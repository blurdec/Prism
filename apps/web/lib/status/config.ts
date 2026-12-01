import 'server-only'

export const timeoutMs = 3_000

export function trustedUrl(value: string | undefined, originOnly = false) {
  if (!value) return null
  try {
    const url = new URL(value)
    if ((url.protocol !== 'https:' && !(url.protocol === 'http:' && isLoopback(url.hostname)))
      || url.username || url.password || url.search || url.hash || (originOnly && url.pathname !== '/')) return null
    return url
  } catch {
    return null
  }
}

export function isLoopback(hostname: string) {
  return ['localhost', '127.0.0.1', '[::1]'].includes(hostname)
}

export async function readJson(response: Response, maxBytes: number): Promise<unknown> {
  if (!response.body || Number(response.headers.get('content-length')) > maxBytes) {
    void response.body?.cancel().catch(() => {})
    throw new Error('Invalid response size')
  }
  const reader = response.body.getReader()
  const decoder = new TextDecoder('utf-8', { fatal: true })
  let size = 0
  let text = ''
  try {
    while (true) {
      const { done, value } = await reader.read()
      if (done) return JSON.parse(text + decoder.decode()) as unknown
      size += value.byteLength
      if (size > maxBytes) throw new Error('Invalid response size')
      text += decoder.decode(value, { stream: true })
    }
  } finally {
    void reader.cancel().catch(() => {})
  }
}

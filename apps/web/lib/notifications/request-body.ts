export class NotificationBodyError extends Error {
  constructor(readonly status: 400 | 413) {
    super('Invalid notification request body')
  }
}

export async function notificationRequestBytes(request: Request, limit: number) {
  if (Number(request.headers.get('content-length')) > limit) throw new NotificationBodyError(413)
  const reader = request.body?.getReader()
  if (!reader) throw new NotificationBodyError(400)
  let size = 0
  const chunks: Uint8Array[] = []
  try {
    while (true) {
      const { value, done } = await reader.read()
      if (done) return Buffer.concat(chunks, size)
      size += value.byteLength
      if (size > limit) throw new NotificationBodyError(413)
      chunks.push(value)
    }
  } finally {
    void reader.cancel().catch(() => {})
  }
}

export function parseJsonBytes(bytes: Uint8Array): unknown {
  return JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(bytes)) as unknown
}

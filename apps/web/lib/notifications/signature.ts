import { createHmac, timingSafeEqual } from 'node:crypto'

const maxMessageAgeMs = 10 * 60 * 1000
const maxClockSkewMs = 60 * 1000

export function verifyTwitchSignature(headers: Headers, bytes: Uint8Array, secret: string, now = Date.now()) {
  const id = headers.get('twitch-eventsub-message-id')
  const time = headers.get('twitch-eventsub-message-timestamp')
  const signature = headers.get('twitch-eventsub-message-signature')

  if (!id || !/^[!-~]{1,200}$/.test(id) || !time
    || !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d{1,9})?Z$/.test(time)
    || !signature || !/^sha256=[\da-f]{64}$/i.test(signature)) return null

  const at = Date.parse(time)
  if (!Number.isFinite(at) || at < now - maxMessageAgeMs || at > now + maxClockSkewMs) return null

  const expected = createHmac('sha256', secret).update(id).update(time).update(bytes).digest()
  return timingSafeEqual(expected, Buffer.from(signature.slice(7), 'hex')) ? id : null
}

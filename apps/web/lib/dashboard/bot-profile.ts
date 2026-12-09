import { isRecord } from '@/lib/notifications/template'

import { parseBotNameStyle, type BotNameStyle } from './bot-name-style'

export type BotProfileChange = Partial<Record<'nick' | 'bio' | 'avatar' | 'banner', string | null>> & {
  nameStyle?: BotNameStyle | null
}
export const maxProfileImageBytes = 1024 * 1024
export const maxProfileRequestBytes = Math.ceil(maxProfileImageBytes / 3) * 4 + 2048

const pngSignature = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10])
const jpegSignature = Buffer.from([255, 216, 255])

function validImage(value: string) {
  const match = /^data:image\/(png|jpeg);base64,([A-Za-z0-9+/]+={0,2})$/.exec(value)
  const encoded = match?.[2]
  if (!encoded || encoded.length > Math.ceil(maxProfileImageBytes / 3) * 4) return false
  const bytes = Buffer.from(encoded, 'base64')
  const signature = match?.[1] === 'png' ? pngSignature : jpegSignature
  return bytes.length <= maxProfileImageBytes && bytes.toString('base64') === encoded
    && bytes.subarray(0, signature.length).equals(signature)
}

export function parseBotProfileChange(value: unknown): BotProfileChange | null {
  if (!isRecord(value)) return null
  const keys = Object.keys(value)
  if ('nameStyle' in value) {
    if (keys.length !== 1) return null
    if (value.nameStyle === null) return { nameStyle: null }
    const nameStyle = parseBotNameStyle(value.nameStyle)
    return nameStyle ? { nameStyle } : null
  }
  if (!keys.length || keys.some(key => key !== 'nick' && key !== 'bio' && key !== 'avatar' && key !== 'banner')
    || (('avatar' in value || 'banner' in value) && keys.length !== 1)) return null

  const result: BotProfileChange = {}
  for (const key of ['nick', 'bio', 'avatar', 'banner'] as const) {
    if (!(key in value)) continue
    const input = value[key]
    if (input === null) { result[key] = null; continue }
    if (typeof input !== 'string') return null
    if (key === 'avatar' || key === 'banner') {
      if (!validImage(input)) return null
      result[key] = input
    } else {
      const text = input.trim()
      if (text.length > (key === 'nick' ? 32 : 190)
        || (key === 'nick' && /[\u0000-\u001f\u007f]/.test(text))
        || text.includes('\u0000')) return null
      result[key] = text || null
    }
  }
  return result
}

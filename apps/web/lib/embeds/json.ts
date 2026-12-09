import { isRecord, parseDiscordMessageTemplate, type NotificationTemplate } from '../notifications/template'
import { embedMessagePayload } from './template'

// JSON can escape each character in a maximum-size draft into six characters.
export const maxEmbedJsonLength = 40_000

export function importEmbedJson(input: string): NotificationTemplate | null {
  if (input.length > maxEmbedJsonLength) return null
  let value: unknown
  try {
    value = JSON.parse(input)
  } catch {
    return null
  }
  if (!isRecord(value)) return null

  let content: unknown = ''
  let embed = value
  if ('content' in value || 'embeds' in value) {
    if (Object.keys(value).some(key => key !== 'content' && key !== 'embeds')) return null
    if ('content' in value) content = value.content
    const embeds = 'embeds' in value ? value.embeds : []
    if (!Array.isArray(embeds) || embeds.length > 1) return null
    if (embeds.length && !isRecord(embeds[0])) return null
    embed = embeds[0] ?? {}
  }
  if (Object.keys(embed).some(key => key !== 'title' && key !== 'description' && key !== 'color')) return null
  const color = 'color' in embed ? embed.color : 0xa78bfa
  if (typeof color !== 'number' || !Number.isInteger(color) || color < 0 || color > 0xffffff) return null

  return parseDiscordMessageTemplate({
    content,
    title: 'title' in embed ? embed.title : '',
    description: 'description' in embed ? embed.description : '',
    color: '#' + color.toString(16).padStart(6, '0'),
  })
}

export function exportEmbedJson(value: NotificationTemplate) {
  const template = parseDiscordMessageTemplate(value)
  if (!template) return null
  const { content, embeds } = embedMessagePayload(template, '')
  return JSON.stringify({ content, embeds }, null, 2)
}

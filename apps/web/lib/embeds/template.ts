import { isRecord, parseDiscordMessageTemplate, type NotificationTemplate } from '../notifications/template'
import { isSnowflake } from '../../types/discord'

export { notificationTemplateLimits as embedTemplateLimits } from '../notifications/template'

export type EmbedInput = { guildId: string; channelId: string; template: NotificationTemplate }
export type EmbedSendInput = EmbedInput & { requestId: string }

export function parseEmbedInput(value: unknown): EmbedInput | null {
  if (!isRecord(value) || Object.keys(value).length !== 3) return null
  const { guildId, channelId } = value
  const template = parseDiscordMessageTemplate(value.template)
  if (!isSnowflake(guildId) || !isSnowflake(channelId) || !template) return null
  return { guildId, channelId, template }
}

export function parseEmbedSendInput(value: unknown): EmbedSendInput | null {
  if (!isRecord(value)) return null
  const { requestId, ...rest } = value
  if (typeof requestId !== 'string' || !/^[a-f\d]{8}-[a-f\d]{4}-4[a-f\d]{3}-[89ab][a-f\d]{3}-[a-f\d]{12}$/i.test(requestId)) return null
  const embed = parseEmbedInput(rest)
  return embed && { ...embed, requestId: requestId.toLowerCase() }
}

export function embedMessagePayload(template: NotificationTemplate, nonce: string) {
  const content = template.content.trim()
  const title = template.title.trim()
  const description = template.description.trim()
  return {
    ...(content && { content }),
    ...((title || description) && {
      embeds: [{
        ...(title && { title }),
        ...(description && { description }),
        color: parseInt(template.color.slice(1), 16),
      }],
    }),
    allowed_mentions: { parse: [] as string[] },
    nonce,
    enforce_nonce: true,
  }
}

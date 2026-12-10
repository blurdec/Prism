import { isRecord, parseDiscordMessageTemplate, type NotificationTemplate } from '../notifications/template'
import { isSnowflake } from '../../types/discord'

export { notificationTemplateLimits as embedTemplateLimits } from '../notifications/template'

export type EmbedTemplateSettings = { template: NotificationTemplate; variablesEnabled?: true }
export type EmbedInput = { guildId: string; channelId: string } & EmbedTemplateSettings

export function storeEmbedTemplate(settings: EmbedTemplateSettings) {
  return { ...settings.template, ...(settings.variablesEnabled && { variablesEnabled: true as const }) }
}

export function readEmbedTemplate(stored: ReturnType<typeof storeEmbedTemplate>): EmbedTemplateSettings {
  const { variablesEnabled, ...template } = stored
  return { template, ...(variablesEnabled === true && { variablesEnabled }) }
}
/** Optional webhook look: the post shows this name and picture instead of Prism's. */
export type EmbedSender = { name: string; avatar: string }
export type EmbedSendInput = EmbedInput & { requestId: string; sender: EmbedSender | null; image: string }

const httpsImage = (value: unknown) => typeof value === 'string' && value.length <= 500 && /^https:\/\/[^\s]+$/i.test(value)

/** Discord refuses webhook names that are empty, over 80 characters or contain "discord" or "clyde". */
export function parseEmbedSender(value: unknown): EmbedSender | null | undefined {
  if (value === undefined || value === null) return null
  if (!isRecord(value) || Object.keys(value).length !== 2) return undefined
  const name = typeof value.name === 'string' ? value.name.trim() : ''
  if (!name || [...name].length > 80 || /discord|clyde/i.test(name) || /[\x00-\x1f]/.test(name)) return undefined
  if (value.avatar !== '' && !httpsImage(value.avatar)) return undefined
  return { name, avatar: value.avatar as string }
}

export function parseEmbedInput(value: unknown): EmbedInput | null {
  if (!isRecord(value)) return null
  const { guildId, channelId, template: rawTemplate, ...options } = value
  if (Object.keys(options).length && (Object.keys(options).length !== 1 || options.variablesEnabled !== true)) return null
  const template = parseDiscordMessageTemplate(rawTemplate)
  if (!isSnowflake(guildId) || !isSnowflake(channelId) || !template) return null
  return { guildId, channelId, template, ...(options.variablesEnabled === true && { variablesEnabled: true }) }
}

export function parseEmbedSendInput(value: unknown): EmbedSendInput | null {
  if (!isRecord(value)) return null
  const { requestId, sender: rawSender, image: rawImage, ...rest } = value
  if (typeof requestId !== 'string' || !/^[a-f\d]{8}-[a-f\d]{4}-4[a-f\d]{3}-[89ab][a-f\d]{3}-[a-f\d]{12}$/i.test(requestId)) return null
  const sender = parseEmbedSender(rawSender)
  const image = rawImage === undefined ? '' : rawImage
  if (sender === undefined || (image !== '' && !httpsImage(image))) return null
  const embed = parseEmbedInput(rest)
  return embed && { ...embed, requestId: requestId.toLowerCase(), sender, image: image as string }
}

export function embedMessagePayload(template: NotificationTemplate, nonce: string, image = '') {
  const content = template.content.trim()
  const title = template.title.trim()
  const description = template.description.trim()
  return {
    ...(content && { content }),
    ...((title || description || image) && {
      embeds: [{
        ...(title && { title }),
        ...(description && { description }),
        ...(image && { image: { url: image } }),
        color: parseInt(template.color.slice(1), 16),
      }],
    }),
    allowed_mentions: { parse: [] as string[] },
    nonce,
    enforce_nonce: true,
  }
}

/** The same message sent through a webhook: no nonce (webhooks don't take one), with the chosen name and picture. */
export function webhookMessagePayload(template: NotificationTemplate, sender: EmbedSender, image = '') {
  const { nonce: _nonce, enforce_nonce: _enforce, ...message } = embedMessagePayload(template, '', image)
  void _nonce; void _enforce
  return { ...message, username: sender.name, ...(sender.avatar && { avatar_url: sender.avatar }) }
}

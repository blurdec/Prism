import { isSnowflake } from '../../types/discord'

export const notificationTemplateLimits = { content: 2_000, title: 256, description: 4_096 } as const
export const notificationTemplateTokens = ['streamer', 'twitchLogin', 'account', 'platform', 'url', 'title', 'game'] as const
export type NotificationVariables = Record<'streamer' | 'twitchLogin' | 'url' | 'title' | 'game', string> & Partial<Record<'account' | 'platform', string>>

export type NotificationTemplate = { content: string; title: string; description: string; color: string }
export type NotificationRuleInput = {
  guildId: string
  twitchLogin: string
  channelId: string
  enabled: boolean
  template: NotificationTemplate
}
export type NotificationRule = NotificationRuleInput & { broadcasterId: string; subscriptionStatus: string | null }

export function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

export function isTwitchLogin(value: unknown): value is string {
  return typeof value === 'string' && /^[a-z\d_]{1,25}$/i.test(value)
}

function validText(value: unknown, max: number): value is string {
  return typeof value === 'string' && value.length <= max && !/[\x00\uD800-\uDFFF]/u.test(value)
}

export function parseDiscordMessageTemplate(value: unknown): NotificationTemplate | null {
  if (!isRecord(value) || Object.keys(value).length !== 4) return null
  const { content, title, description, color } = value
  if (!validText(content, notificationTemplateLimits.content)
    || !validText(title, notificationTemplateLimits.title)
    || !validText(description, notificationTemplateLimits.description)
    || ![content, title, description].some(text => text.trim())
    || typeof color !== 'string' || !/^#[a-f\d]{6}$/i.test(color)) return null

  return { content, title, description, color }
}

export function parseNotificationRuleInput(value: unknown): NotificationRuleInput | null {
  if (!isRecord(value) || Object.keys(value).length !== 5) return null
  const { guildId, twitchLogin, channelId, enabled } = value
  const template = parseDiscordMessageTemplate(value.template)
  if (!isSnowflake(guildId) || !isSnowflake(channelId) || !isTwitchLogin(twitchLogin)
    || typeof enabled !== 'boolean' || !template) return null

  return { guildId, twitchLogin: twitchLogin.toLowerCase(), channelId, enabled, template }
}

export function renderNotificationTemplate(template: NotificationTemplate, variables: NotificationVariables): NotificationTemplate {
  const fill = (key: keyof typeof notificationTemplateLimits) =>
    template[key].replace(/\{(streamer|twitchLogin|account|platform|url|title|game)\}/g, (_, token: keyof NotificationVariables) => variables[token] ?? (token === 'account' ? variables.twitchLogin : token === 'platform' ? 'Twitch' : ''))
      .slice(0, notificationTemplateLimits[key]).replace(/[\uD800-\uDBFF]$/, '').trim()

  return { ...template, content: fill('content'), title: fill('title'), description: fill('description') }
}

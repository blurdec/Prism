import { isSnowflake } from '../../types/discord'
import type { NotificationTemplate } from '../notifications/template'

export function embedTemplateValues(guildName: string, guildId: string, channelId: string) {
  return {
    'server.name': guildName,
    'channel.link': isSnowflake(channelId) ? `https://discord.com/channels/${guildId}/${channelId}` : null,
  }
}

const embedVariablePattern = /\{(server\.name|channel\.link)\}/g

export function hasEmbedVariables(template: NotificationTemplate) {
  return [template.content, template.title, template.description].some(text => text.search(embedVariablePattern) !== -1)
}

export function renderEmbedTemplate(template: NotificationTemplate, values: ReturnType<typeof embedTemplateValues>): NotificationTemplate {
  const fill = (text: string) => text.replace(embedVariablePattern, (token, key: keyof typeof values) => values[key] ?? token)
  return { ...template, content: fill(template.content), title: fill(template.title), description: fill(template.description) }
}

export function unknownEmbedVariables(template: NotificationTemplate, values: ReturnType<typeof embedTemplateValues>) {
  const names = new Set<string>()
  for (const text of [template.content, template.title, template.description]) {
    for (const match of text.matchAll(/\{([a-z][a-z0-9]*(?:\.[a-z][a-z0-9]*)*)\}/gi)) {
      if (!Object.hasOwn(values, match[1]!)) names.add(match[0])
    }
  }
  return [...names]
}

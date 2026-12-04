import { createHmac, timingSafeEqual } from 'node:crypto'
import { isSnowflake } from '@/types/discord'
import { maxSuggestion } from './suggestions'

export const suggestionPrefix = 'prism:sug:'

type Action = 'open' | 'view' | 'submitted'

export function signSuggestionControl(secret: string, action: Action, guildId: string, messageId?: string) {
  const payload = [action, guildId, ...(messageId ? [messageId] : [])].join(':')
  const tag = createHmac('sha256', Buffer.from(secret, 'hex')).update(suggestionPrefix + payload).digest('base64url').slice(0, 22)
  return suggestionPrefix + payload + ':' + tag
}

export function readSuggestionControl(secret: string, customId: string, guildId: string) {
  const [prism, kind, action, boundGuild, tail, modalTag, extra] = customId.split(':')
  const messageId = action === 'submitted' ? tail : undefined
  if (prism !== 'prism' || kind !== 'sug' || !isSnowflake(boundGuild) || boundGuild !== guildId || extra !== undefined) return null
  if (action !== 'open' && action !== 'view' && action !== 'submitted') return null
  if (action === 'submitted' ? !isSnowflake(messageId) || !modalTag : modalTag !== undefined) return null
  const expected = signSuggestionControl(secret, action, guildId, messageId)
  if (!/^[a-zA-Z0-9_:-]+$/.test(customId) || customId.length !== expected.length
    || !timingSafeEqual(Buffer.from(customId), Buffer.from(expected))) return null
  return { action, messageId }
}

export function suggestionModal(secret: string, guildId: string, messageId: string) {
  return {
    custom_id: signSuggestionControl(secret, 'submitted', guildId, messageId),
    title: 'Share a suggestion',
    components: [{ type: 18, label: 'What should improve?', component: {
      type: 4, custom_id: 'suggestion', style: 2, min_length: 10, max_length: maxSuggestion, required: true,
    } }],
  }
}

export function suggestionPanelPayload(secret: string, guildId: string) {
  return {
    flags: 32768,
    allowed_mentions: { parse: [] },
    components: [{ type: 17, accent_color: 0x38bdf8, components: [
      { type: 10, content: '## Community suggestions\nShare an idea for this server. Your suggestion goes privately to the server’s review team.' },
      { type: 1, components: [
        { type: 2, style: 1, label: 'Send suggestion', custom_id: signSuggestionControl(secret, 'open', guildId) },
        { type: 2, style: 2, label: 'My suggestions', custom_id: signSuggestionControl(secret, 'view', guildId) },
      ] },
    ] }],
  }
}

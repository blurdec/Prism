import 'server-only'
import type { DashboardConfig } from '@/lib/dashboard/config'
import { isRecord } from '@/lib/notifications/template'
import { isSnowflake } from '@/types/discord'
import { readInteractionContext } from './runtime'
import { readSuggestionControl, suggestionModal } from './suggestion-signing'
import { parseSuggestionForm, suggestionStatusText } from './suggestions'
import { listMySuggestions, readSuggestionPanel, submitSuggestion } from './suggestions-server'

function eligibleMember(payload: Record<string, unknown>) {
  const context = readInteractionContext(payload)
  return context && !context.member.bot && isRecord(payload.member) && payload.member.pending !== true ? context : null
}

export function openSuggestion(config: DashboardConfig, customId: string, payload: Record<string, unknown>) {
  const context = eligibleMember(payload)
  if (!context?.messageId) return null
  const control = readSuggestionControl(config.sessionSecret, customId, context.guildId)
  return control?.action === 'open' ? suggestionModal(config.sessionSecret, context.guildId, context.messageId) : null
}

export async function finishSuggestion(config: DashboardConfig, customId: string, payload: Record<string, unknown>) {
  const unavailable = 'This suggestion panel is unavailable. Use the current one for your server.'
  const context = eligibleMember(payload)
  if (!context) return unavailable
  const control = readSuggestionControl(config.sessionSecret, customId, context.guildId)
  if (!control) return unavailable
  const { guildId, channelId, member } = context
  if (control.action === 'submitted' && payload.type === 5 && control.messageId && isSnowflake(payload.id)) {
    const content = parseSuggestionForm(payload.data)
    if (!content) return 'Enter a suggestion of 10 to 1,000 characters.'
    const saved = await submitSuggestion(config, {
      guildId, channelId, panelId: control.messageId, memberId: member.userId, interactionId: payload.id, content,
    })
    if (saved === 'saved') return 'Your suggestion was saved for review. Use My suggestions to check the decision.'
    if (saved === 'cooldown') return 'You can send one suggestion per minute. Try again shortly.'
    return unavailable
  }
  if (control.action !== 'view' || payload.type !== 3) return unavailable
  const panel = await readSuggestionPanel(config, guildId)
  if (!panel || panel.messageId !== context.messageId || panel.channelId !== channelId) return unavailable
  const rows = await listMySuggestions(config, guildId, member.userId)
  if (!rows.length) return 'You have not submitted suggestions in this server.'
  const clean = (value: string) => value.replace(/\s+/g, ' ').replace(/[@<>`]/g, character => ({ '@': '＠', '<': '‹', '>': '›', '`': '′' })[character] ?? '')
  return [
    'Your latest suggestions',
    ...rows.map((row, index) => [
      `${index + 1}. ${suggestionStatusText[row.status]} · ${clean(row.content)}`,
      ...(row.note ? ['Review note: ' + clean(row.note)] : []),
    ].join('\n')),
  ].join('\n\n')
}

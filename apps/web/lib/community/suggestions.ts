import { isRecord } from '@/lib/notifications/template'
import { isSnowflake } from '@/types/discord'

export const suggestionStates = ['pending', 'accepted', 'rejected'] as const
export type SuggestionState = (typeof suggestionStates)[number]
export type Suggestion = { id: string; memberId: string; content: string; status: SuggestionState; note: string | null; createdAt: string }
export type SuggestionPanel = { channelId: string; messageId: string }

export type SuggestionChange =
  | { action: 'publish'; channelId: string }
  | { action: 'review'; id: string; status: 'accepted' | 'rejected'; note: string }

export const suggestionStatusText: Record<SuggestionState, string> = {
  pending: 'Pending review',
  accepted: 'Accepted',
  rejected: 'Declined',
}

export const maxSuggestion = 1_000
export const maxSuggestionReview = 300
const noControls = /^[^\x00-\x08\x0b-\x1f\x7f]*$/

export function parseSuggestionChange(raw: unknown): SuggestionChange | null {
  if (!isRecord(raw)) return null
  if (raw.action === 'publish' && Object.keys(raw).length === 2 && isSnowflake(raw.channelId)) {
    return { action: raw.action, channelId: raw.channelId }
  }
  if (raw.action === 'review' && Object.keys(raw).length === 4 && isSnowflake(raw.id)
    && (raw.status === 'accepted' || raw.status === 'rejected') && typeof raw.note === 'string'
    && raw.note.length <= maxSuggestionReview && noControls.test(raw.note)) {
    return { action: raw.action, id: raw.id, status: raw.status, note: raw.note.trim() }
  }
  return null
}

export function parseSuggestionForm(value: unknown): string | null {
  if (!isRecord(value) || !Array.isArray(value.components) || value.components.length !== 1) return null
  const [row] = value.components
  if (!isRecord(row) || row.type !== 18 || !isRecord(row.component)) return null
  const input = row.component
  if (input.type !== 4 || input.custom_id !== 'suggestion' || typeof input.value !== 'string') return null
  const content = input.value.trim()
  return [...content].length >= 10 && content.length <= maxSuggestion && noControls.test(content) ? content : null
}

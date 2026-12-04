import { isRecord } from '@/lib/notifications/template'
import { isSnowflake } from '@/types/discord'

export const maxFaqEntries = 8
export const maxFaqQuestion = 100
export const maxFaqAnswer = 350
export type FaqEntry = { question: string; answer: string }
export type FaqDraft = { channelId: string; entries: FaqEntry[] }
export type PublishedFaq = FaqDraft & { messageId: string; publishedAt: string }

export function parseFaq(value: unknown): FaqDraft | null {
  if (!isRecord(value) || Object.keys(value).length !== 2 || !isSnowflake(value.channelId)
    || !Array.isArray(value.entries) || value.entries.length < 1 || value.entries.length > maxFaqEntries) return null

  const entries: FaqEntry[] = []
  for (const entry of value.entries) {
    if (!isRecord(entry) || Object.keys(entry).length !== 2 || typeof entry.question !== 'string' || typeof entry.answer !== 'string') return null
    const question = entry.question.trim()
    const answer = entry.answer.trim()
    if (!question || question.length > maxFaqQuestion || /\p{Cc}/u.test(question)
      || !answer || answer.length > maxFaqAnswer || /\p{Cc}/u.test(answer.replace(/[\r\n\t]/g, ''))) return null
    entries.push({ question, answer })
  }
  return { channelId: value.channelId, entries }
}

export function faqPayload(entries: FaqEntry[]) {
  return {
    flags: 1 << 15,
    allowed_mentions: { parse: [] },
    components: [{
      type: 17,
      accent_color: 0x9B87F5,
      components: [
        { type: 10, content: '## Frequently asked questions' },
        ...entries.map(({ question, answer }) => ({ type: 10, content: '**' + question.replace(/[\\*_~`|]/g, '\\$&') + '**\n' + answer })),
      ],
    }],
  }
}

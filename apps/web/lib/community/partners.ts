import type { GuildCommand } from './tools'
import { toolLimits, type PartnerSettings } from './settings'

export const partnerCommand: GuildCommand = {
  name: 'partner', description: 'Log a new partner server and post the thank-you message',
  options: [
    { type: 3, name: 'server', description: 'Partner server name', required: true, max_length: toolLimits.partnerName },
    { type: 6, name: 'contact', description: 'The partner server’s representative', required: false },
  ],
}

export type PartnerInput = { partner: string; contactId: string | null }

/** Reads /partner options. Mentions and line breaks in the name are flattened so the post can't ping anyone. */
export function parsePartnerInput(data: unknown): PartnerInput | null {
  const options = typeof data === 'object' && data !== null ? (data as { options?: unknown }).options : null
  if (!Array.isArray(options)) return null
  const value = (name: string) => options.find(item => typeof item === 'object' && item !== null && (item as { name?: unknown }).name === name) as { value?: unknown } | undefined
  const raw = value('server')?.value
  const partner = typeof raw === 'string' ? raw.replace(/[\r\n]+/g, ' ').replace(/@/g, '@​').trim().slice(0, toolLimits.partnerName) : ''
  const contact = value('contact')?.value
  if (!partner) return null
  return { partner, contactId: typeof contact === 'string' && /^\d{17,20}$/.test(contact) ? contact : null }
}

export type PartnerCounts = { week: number; total: number }

/** Bangkok-time Monday 00:00 of the current week, as a UTC instant. */
export function partnerWeekStart(now: Date) {
  const bangkok = new Date(now.getTime() + 7 * 3_600_000)
  const day = (bangkok.getUTCDay() + 6) % 7
  return new Date(Date.UTC(bangkok.getUTCFullYear(), bangkok.getUTCMonth(), bangkok.getUTCDate() - day) - 7 * 3_600_000)
}

export function partnerEmbed(settings: PartnerSettings, input: PartnerInput & { staffId: string }, counts: PartnerCounts) {
  const fill = (text: string) => text
    .replaceAll('{partner}', input.partner)
    .replaceAll('{staff}', `<@${input.staffId}>`)
    .replaceAll('{contact}', input.contactId ? `<@${input.contactId}>` : '-')
    .replaceAll('{week}', String(counts.week))
    .replaceAll('{total}', String(counts.total))
  const title = fill(settings.title).slice(0, 256)
  return {
    ...(title && { title }),
    description: fill(settings.message).slice(0, 4096),
    color: Number.parseInt(settings.color.slice(1), 16),
    ...(settings.image && { image: { url: settings.image } }),
    timestamp: new Date().toISOString(),
  }
}

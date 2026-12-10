import { isRecord, parseDiscordMessageTemplate } from '@/lib/notifications/template'
import type { EmbedTemplateSettings } from './template'

export type EmbedPreset = { id: string; name: string } & EmbedTemplateSettings
export type PresetChange = ({ action: 'save'; name: string } & EmbedTemplateSettings) | { action: 'delete'; id: string }
export const maxEmbedPresets = 20

export const embedStarters: EmbedPreset[] = [
  { id: 'event', name: 'Community event', template: { content: '', title: 'Community event', description: 'Check the event details and confirm whether you can attend.', color: '#38bdf8' } },
  { id: 'maintenance', name: 'Maintenance notice', template: { content: '', title: 'Scheduled maintenance', description: 'We will post updates here and confirm when services resume.', color: '#d97706' } },
  { id: 'guidelines', name: 'Channel guidelines', template: { content: '', title: 'Channel guidelines', description: 'Keep conversations on topic and contact the moderation team if you need help.', color: '#a78bfa' } },
]

export function parsePresetChange(value: unknown): PresetChange | null {
  if (!isRecord(value)) return null
  if (value.action === 'delete' && typeof value.id === 'string' && /^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/.test(value.id)) {
    return { action: 'delete', id: value.id }
  }
  if (value.action !== 'save' || typeof value.name !== 'string') return null
  const name = value.name.trim()
  if (!name || name.length > 60 || /[\u0000-\u001f\u007f]/.test(name)) return null
  if (value.variablesEnabled !== undefined && value.variablesEnabled !== true) return null
  const template = parseDiscordMessageTemplate(value.template)
  return template ? { action: 'save', name, template, ...(value.variablesEnabled === true && { variablesEnabled: true }) } : null
}

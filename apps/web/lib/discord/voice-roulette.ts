import type { MusicRequest } from '../music/commands'
import { imageLink } from '../community/settings'

// Random voice room panel: buttons that move the presser to a random voice channel (any, one with people, an empty
// one) or out of voice. The Music Worker does the move, because only the gateway knows who sits in which channel.

export const voiceRoulettePrefix = 'prism:vroom:'
export const voiceRouletteModes = ['any', 'busy', 'empty', 'leave'] as const
export type VoiceRouletteMode = typeof voiceRouletteModes[number]

export type VoiceRoulettePanel = { title: string; message: string; color: string; image: string }

export function parseVoiceRoulettePanel(value: unknown): VoiceRoulettePanel | null {
  if (typeof value !== 'object' || value === null) return null
  const { title, message, color, image } = value as Record<string, unknown>
  if (typeof title !== 'string' || title.length > 100 || typeof message !== 'string' || !message.trim() || message.length > 1000) return null
  if (typeof color !== 'string' || !/^#[0-9a-f]{6}$/i.test(color) || !imageLink(image)) return null
  return { title: title.trim(), message: message.trim(), color: color.toLowerCase(), image }
}

const labels: Record<VoiceRouletteMode, [string, number]> = {
  any: ['สุ่มห้อง', 1], busy: ['สุ่มห้องมีคน', 1], empty: ['สุ่มห้องไม่มีคน', 1], leave: ['ออกห้อง', 4],
}

export function voiceRoulettePayload(panel: VoiceRoulettePanel) {
  const button = (mode: VoiceRouletteMode) => ({ type: 2, style: labels[mode][1], label: labels[mode][0], custom_id: voiceRoulettePrefix + mode })
  return {
    allowed_mentions: { parse: [] },
    embeds: [{
      ...(panel.title ? { title: panel.title } : {}), description: panel.message, color: Number.parseInt(panel.color.slice(1), 16),
      ...(panel.image ? { image: { url: panel.image } } : {}),
    }],
    components: [
      { type: 1, components: [button('any'), button('busy')] },
      { type: 1, components: [button('empty'), button('leave')] },
    ],
  }
}

export function parseVoiceRouletteButton(customId: string): MusicRequest | null {
  const mode = customId.slice(voiceRoulettePrefix.length)
  return customId.startsWith(voiceRoulettePrefix) && voiceRouletteModes.some(item => item === mode)
    ? { action: 'voice-random', query: mode, position: null } : null
}

export const defaultVoiceRoulettePanel: VoiceRoulettePanel = {
  title: 'ระบบกดสุ่มลงห้องเสียงอัตโนมัติ',
  message: '🎲 สุ่มลงห้องเสียง\n👥 สุ่มลงห้องที่มีคน\n🌙 สุ่มลงห้องที่ไม่มีคน\n🚪 ออกจากห้องเสียง\n\n-# ต้องอยู่ในห้องเสียงก่อนกดสุ่ม',
  color: '#8c9bff', image: '',
}

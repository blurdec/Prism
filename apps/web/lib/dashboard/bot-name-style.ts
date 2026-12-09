import { isRecord } from '@/lib/notifications/template'

export const botNameFonts = [
  { id: 11, label: 'Default', family: 'inherit' },
  { id: 3, label: 'Sakura', family: 'system-ui, sans-serif' },
  { id: 4, label: 'Jellybean', family: '"Cooper Black", Georgia, serif' },
  { id: 6, label: 'Modern', family: '"Avenir Next", system-ui, sans-serif' },
  { id: 7, label: 'Medieval', family: '"Copperplate", Georgia, serif' },
  { id: 8, label: '8Bit', family: '"JetBrains Mono Variable", monospace' },
  { id: 10, label: 'Vampyre', family: '"Palatino Linotype", Palatino, serif' },
  { id: 12, label: 'Tempo', family: 'Georgia, serif' },
  { id: 13, label: 'Monkey Bars', family: '"Comic Sans MS", cursive' },
  { id: 14, label: 'Mainframe', family: '"JetBrains Mono Variable", monospace' },
  { id: 15, label: 'Headbang', family: 'Impact, fantasy' },
  { id: 16, label: 'Journal', family: '"Bradley Hand", cursive' },
] as const

export const botNameEffects = [
  { id: 1, label: 'Solid', twoColors: false },
  { id: 2, label: 'Gradient', twoColors: true },
  { id: 3, label: 'Neon', twoColors: false },
  { id: 4, label: 'Toon', twoColors: false },
  { id: 5, label: 'Pop', twoColors: false },
  { id: 6, label: 'Glow', twoColors: true },
] as const

export type BotNameStyle = { fontId: number; effectId: number; colors: number[] }

export function parseBotNameStyle(value: unknown): BotNameStyle | null {
  if (!isRecord(value) || Object.keys(value).length !== 3) return null
  const font = botNameFonts.find(option => option.id === value.fontId)
  const effect = botNameEffects.find(option => option.id === value.effectId)
  if (!font || !effect || !Array.isArray(value.colors) || !value.colors.length
    || value.colors.length > (effect.twoColors ? 2 : 1)
    || !value.colors.every(color => Number.isInteger(color) && color >= 0 && color <= 0xffffff)) return null
  return { fontId: font.id, effectId: effect.id, colors: value.colors }
}

export function readBotNameStyle(value: unknown): BotNameStyle | null {
  if (!isRecord(value)) return null
  return parseBotNameStyle({ fontId: value.font_id, effectId: value.effect_id, colors: value.colors })
}

export function sameBotNameStyle(first: BotNameStyle, second: BotNameStyle | null) {
  return second !== null && first.fontId === second.fontId && first.effectId === second.effectId
    && first.colors.length === second.colors.length && first.colors.every((color, index) => second.colors[index] === color)
}

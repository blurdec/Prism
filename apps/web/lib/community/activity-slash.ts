import { commandInput } from './tools'

export function parseGiveawayCommand(data: unknown): { mode: 'end' | 'reroll'; giveawayId: string } | null {
  const { sub, values } = commandInput(data)
  const id = values.id
  if ((sub !== 'end' && sub !== 'reroll') || typeof id !== 'string') return null
  if (!/^[1-9][0-9]{0,18}$/.test(id) || BigInt(id) > 9_223_372_036_854_775_807n) return null
  return { mode: sub, giveawayId: id }
}

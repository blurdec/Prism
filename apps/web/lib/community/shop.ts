import { isRecord } from '@/lib/notifications/template'
import { isSnowflake } from '@/types/discord'

export const shopChannelTypes = [0, 2, 5]
export const weekdays = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']
export type Shop = { enabled: boolean; channelId: string; zone: string; days: number[]; opens: string; closes: string; openName: string; closedName: string }
export type ShopView = { rule: Shop; state: 'open' | 'closed' | null; issue: string | null; checkedAt: string | null }

export function parseShop(value: unknown): Shop | null {
  if (!isRecord(value)) return null
  const { enabled, channelId, zone, days, opens, closes, openName, closedName } = value
  const time = /^(?:[01][0-9]|2[0-3]):[0-5][0-9]$/
  const name = /^[a-z0-9][a-z0-9-]{0,79}$/
  if (typeof enabled !== 'boolean' || !isSnowflake(channelId)
    || typeof zone !== 'string' || zone.length > 64 || !/^[A-Za-z][A-Za-z0-9_+/-]*$/.test(zone)
    || !Array.isArray(days) || !days.length || days.length > 7 || new Set(days).size !== days.length
    || !days.every(day => Number.isInteger(day) && day >= 0 && day <= 6)
    || typeof opens !== 'string' || typeof closes !== 'string' || !time.test(opens) || !time.test(closes) || opens === closes
    || typeof openName !== 'string' || typeof closedName !== 'string' || !name.test(openName) || !name.test(closedName) || openName === closedName) return null
  try { new Intl.DateTimeFormat('en', { timeZone: zone }) } catch { return null }
  return { enabled, channelId, zone, days: days.toSorted((a, b) => a - b), opens, closes, openName, closedName }
}

export function shopIsOpen(rule: Shop, date: Date) {
  const parts = new Intl.DateTimeFormat('en', {
    timeZone: rule.zone, weekday: 'short', hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
  }).formatToParts(date)
  const day = weekdays.indexOf(parts.find(part => part.type === 'weekday')?.value ?? '')
  const clock = parts.find(part => part.type === 'hour')?.value + ':' + parts.find(part => part.type === 'minute')?.value
  if (rule.opens < rule.closes) return rule.days.includes(day) && clock >= rule.opens && clock < rule.closes
  return (rule.days.includes(day) && clock >= rule.opens) || (rule.days.includes((day + 6) % 7) && clock < rule.closes)
}

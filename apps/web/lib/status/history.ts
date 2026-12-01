import 'server-only'
import { readJson, timeoutMs, trustedUrl } from './config'
import { serviceIds, type HistoryDay, type HistoryState, type ServiceId, type StatusHistory } from './types'

const dayCount = 30
const historyTtl = 5 * 60_000
const states = new Set<unknown>(['up', 'degraded', 'down', 'unknown'])
const dateFormat = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Bangkok', dateStyle: 'short' })
let cached: { expires: number; sample: Promise<StatusHistory> } | undefined

const demoIncidents: Partial<Record<ServiceId, Partial<Record<number, HistoryState>>>> = {
  web: { 8: 'degraded' },
  interactions: { 8: 'degraded', 15: 'degraded' },
  'supabase-db': { 12: 'degraded' },
  'supabase-auth': { 14: 'degraded' },
  lavalink: { 7: 'degraded', 8: 'down', 9: 'degraded', 22: 'degraded' },
}

function dateWindow(now: Date) {
  const end = Date.parse(dateFormat.format(now))
  return Array.from({ length: dayCount }, (_, index) => new Date(end - (dayCount - 1 - index) * 86_400_000).toISOString().slice(0, 10))
}

function dateIsValid(date: unknown): date is string {
  if (typeof date !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(date)) return false
  const parsed = new Date(date)
  return Number.isFinite(parsed.getTime()) && parsed.toISOString().slice(0, 10) === date
}

function asRecord(value: unknown): Record<string, unknown> {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) throw new Error('Invalid history record')
  return value as Record<string, unknown>
}

function parseFeed(value: unknown) {
  const { days } = asRecord(value)
  if (!Array.isArray(days) || days.length > dayCount) throw new Error('Invalid history days')
  const result = new Map<string, Partial<Record<ServiceId, HistoryState>>>()
  for (const row of days) {
    const { date, services } = asRecord(row)
    const statuses = asRecord(services)
    if (!dateIsValid(date) || result.has(date)) throw new Error('Invalid history date')
    for (const [key, state] of Object.entries(statuses)) {
      if (!serviceIds.some((service) => key === service) || !states.has(state)) throw new Error('Invalid history state')
    }
    result.set(date, statuses as Partial<Record<ServiceId, HistoryState>>)
  }
  return result
}

function row(date: string, stateFor: (id: ServiceId) => HistoryState): HistoryDay {
  const services = Object.fromEntries(serviceIds.map((id) => [id, stateFor(id)])) as HistoryDay['services']
  return { date, services }
}

async function fetchHistory(now: Date): Promise<StatusHistory> {
  const dates = dateWindow(now)
  const configuredUrl = process.env.STATUS_HISTORY_URL
  if (!configuredUrl) {
    return { mode: 'demo', days: dates.map((date, index) => row(date, (id) => demoIncidents[id]?.[index] ?? 'up')) }
  }
  const url = trustedUrl(configuredUrl)
  const token = process.env.STATUS_HISTORY_TOKEN
  try {
    if (!url) throw new Error('Invalid history URL')
    const response = await fetch(url, {
      cache: 'no-store', redirect: 'error', signal: AbortSignal.timeout(timeoutMs),
      headers: { Accept: 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    })
    if (!response.ok || !response.headers.get('content-type')?.includes('application/json')) {
      void response.body?.cancel().catch(() => {})
      throw new Error('Invalid history response')
    }
    const byDate = parseFeed(await readJson(response, 32_768))
    return { mode: 'monitored', days: dates.map((date) => row(date, (id) => byDate.get(date)?.[id] ?? 'unknown')) }
  } catch {
    return { mode: 'unavailable', days: dates.map((date) => row(date, () => 'unknown')) }
  }
}

export function statusHistory() {
  const now = new Date()
  if (!cached || cached.expires <= now.getTime()) cached = { expires: now.getTime() + historyTtl, sample: fetchHistory(now) }
  return cached.sample
}

import 'server-only'
import postgres from 'postgres'
import { defaultLocale, localizePath } from '@/lib/i18n'
import { isSnowflake } from '@/types/discord'
import { databaseTls, runtimeDatabaseUrl } from '../supabase/database-tls'
import { readJson, timeoutMs, trustedUrl } from './config'
import type { Probe, StatusSample } from './types'

const sampleTtl = 30_000
const degradedAfterMs = 1_200
const unconfigured: Probe = { state: 'unconfigured', latencyMs: null }
let db: ReturnType<typeof postgres> | undefined
let lastDatabaseError: string | undefined
let cached: { expires: number; sample: Promise<StatusSample> } | undefined

async function timedCheck(check: (signal: AbortSignal) => Promise<boolean>): Promise<Probe> {
  const start = performance.now()
  const signal = AbortSignal.timeout(timeoutMs)
  let onTimeout: () => void
  const deadline = new Promise<never>((_, reject) => {
    onTimeout = () => reject(signal.reason)
    signal.addEventListener('abort', onTimeout, { once: true })
  })
  try {
    const passed = await Promise.race([check(signal), deadline])
    const latencyMs = Math.round(performance.now() - start)
    if (!passed) return { state: 'down', latencyMs, reason: 'response' }
    return latencyMs >= degradedAfterMs
      ? { state: 'degraded', latencyMs, reason: 'slow' }
      : { state: 'up', latencyMs }
  } catch {
    return { state: 'down', latencyMs: null, reason: signal.aborted ? 'timeout' : 'request' }
  } finally {
    signal.removeEventListener('abort', onTimeout!)
  }
}

function probe(url: URL, init: RequestInit, passes: (response: Response) => boolean | Promise<boolean>) {
  return timedCheck(async (signal) => {
    const response = await fetch(url, { ...init, redirect: 'error', cache: 'no-store', signal })
    try {
      return await passes(response)
    } finally {
      if (!response.bodyUsed) void response.body?.cancel().catch(() => {})
    }
  })
}

function webChecks(origin: URL | null) {
  if (!origin) return [unconfigured, unconfigured] as const
  const web = probe(new URL(localizePath('/', defaultLocale), origin), { method: 'HEAD' }, (response) => response.ok)
  const interactions = probe(new URL('/api/discord/interactions', origin), {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}',
  }, async (response) => {
    if (response.status !== 401 || !response.headers.get('content-type')?.includes('application/json')) return false
    const payload = await readJson(response, 4_096)
    return typeof payload === 'object' && payload !== null && 'error' in payload && payload.error === 'invalid_signature'
  }).then((result): Probe => {
    if ((result.state === 'up' || result.state === 'degraded') && (!isSnowflake(process.env.DISCORD_APPLICATION_ID)
      || !/^[a-f0-9]{64}$/i.test(process.env.DISCORD_PUBLIC_KEY ?? ''))) {
      return { ...result, state: 'unconfigured', reason: 'discord-config' }
    }
    return result
  })
  return [web, interactions] as const
}

function supabaseDatabase() {
  const value = process.env.SUPABASE_DATABASE_URL
  if (!value) return unconfigured
  try {
    const url = new URL(value)
    if (!['postgres:', 'postgresql:'].includes(url.protocol) || !url.hostname) return unconfigured
    const connection = db ??= postgres(runtimeDatabaseUrl(value), {
      prepare: false, fetch_types: false, max: 1, idle_timeout: 5,
      connect_timeout: 2, queue_timeout: 2, query_timeout: 2, cancel_timeout: 1,
      ssl: databaseTls(url.hostname),
    })
    return timedCheck(async (signal) => {
      try {
        const [row] = await connection<{ ok: number }[]>`select 1 as ok`.signal(signal)
        lastDatabaseError = undefined
        return row?.ok === 1
      } catch (error) {
        const rawCode = error && typeof error === 'object' && 'code' in error ? error.code : null
        const code = typeof rawCode === 'string' && /^[A-Z0-9_]{3,60}$/.test(rawCode) ? rawCode : 'UNKNOWN'
        if (code !== lastDatabaseError) {
          console.warn('[prism] Database health check failed (%s)', code)
          lastDatabaseError = code
        }
        throw error
      }
    })
  } catch {
    return unconfigured
  }
}

function supabaseAuth() {
  const origin = trustedUrl(process.env.NEXT_PUBLIC_SUPABASE_URL, true)
  const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY
  if (!origin || !key) return unconfigured
  return probe(new URL('/auth/v1/health', origin), { headers: { apikey: key } }, async (response) => {
    if (!response.ok || !response.headers.get('content-type')?.includes('application/json')) return false
    const payload = await readJson(response, 4_096)
    return typeof payload === 'object' && payload !== null && 'name' in payload && payload.name === 'GoTrue'
  })
}

function lavalinkCheck() {
  const origin = trustedUrl(process.env.LAVALINK_URL, true)
  const password = process.env.LAVALINK_PASSWORD
  if (!origin || !password) return unconfigured
  return probe(new URL('/v4/info', origin), { headers: { Authorization: password } }, (response) =>
    response.ok && Boolean(response.headers.get('content-type')?.includes('application/json')))
}

async function measure(): Promise<StatusSample> {
  const vercelHost = process.env.VERCEL_PROJECT_PRODUCTION_URL ?? process.env.VERCEL_URL
  const localOrigin = process.env.NODE_ENV === 'development' ? `http://127.0.0.1:${process.env.PORT ?? 3000}` : undefined
  const siteOrigin = process.env.PRISM_PUBLIC_SITE_URL?.trim()
  const origin = trustedUrl(process.env.STATUS_WEB_ORIGIN ?? siteOrigin ?? (vercelHost ? `https://${vercelHost}` : localOrigin), true)
  const [web, interactions, db, auth, lavalink] = await Promise.all([...webChecks(origin), supabaseDatabase(), supabaseAuth(), lavalinkCheck()])
  return { checkedAt: new Date().toISOString(), services: { web, interactions, 'supabase-db': db, 'supabase-auth': auth, lavalink } }
}

export function sampleStatus() {
  const now = Date.now()
  if (!cached || cached.expires <= now) cached = { expires: now + sampleTtl, sample: measure() }
  return cached.sample
}

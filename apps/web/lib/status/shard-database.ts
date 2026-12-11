import 'server-only'
import postgres from 'postgres'
import { databaseTls, runtimeDatabaseUrl } from '@/lib/supabase/database-tls'
import { parseShardSnapshot, type ShardReport } from './shards'

let connection: ReturnType<typeof postgres> | undefined

export function shardStatusSecret() {
  const value = process.env.PRISM_SHARD_STATUS_TOKEN
  return value && /^[a-f0-9]{64}$/i.test(value) ? value : null
}

function database() {
  const url = process.env.SUPABASE_DATABASE_URL
  if (!url) return null
  return connection ??= postgres(runtimeDatabaseUrl(url), {
    prepare: false, fetch_types: false, max: 1, idle_timeout: 10,
    connect_timeout: 2, queue_timeout: 2, query_timeout: 2, cancel_timeout: 1,
    ssl: databaseTls(new URL(url).hostname),
  })
}

export async function saveShardSnapshot(snapshot: NonNullable<ReturnType<typeof parseShardSnapshot>>, signal: AbortSignal) {
  const sql = database()
  if (!sql) return false
  await sql`
    insert into prism_status.gateway_snapshot (singleton, payload, received_at)
    values (true, ${sql.json(snapshot)}, statement_timestamp())
    on conflict (singleton) do update
    set payload = excluded.payload, received_at = excluded.received_at
    where prism_status.gateway_snapshot.received_at < excluded.received_at
  `.signal(signal)
  return true
}

export async function readShardReport(): Promise<ShardReport> {
  if (!shardStatusSecret()) return { mode: 'unconfigured' }

  try {
    const sql = database()
    if (!sql) return { mode: 'unconfigured' }
    const [row] = await sql<{ payload: unknown; checked_at: string; stale: boolean }[]>`
      select payload, received_at::text as checked_at,
        received_at < statement_timestamp() - interval '90 seconds' as stale
      from prism_status.gateway_snapshot where singleton = true
    `.signal(AbortSignal.timeout(3_000))
    if (!row) return { mode: 'waiting' }
    const snapshot = parseShardSnapshot(row.payload)
    if (!snapshot) return { mode: 'unavailable' }
    return { mode: row.stale ? 'stale' : 'live', checkedAt: new Date(row.checked_at).toISOString(), ...snapshot }
  } catch {
    return { mode: 'unavailable' }
  }
}

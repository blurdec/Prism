export type Shard = {
  id: number
  connected: boolean
  latencyMs: number | null
  servers: number
}

export type ShardReport =
  | { mode: 'unconfigured' | 'waiting' | 'unavailable' }
  | { mode: 'live' | 'stale'; checkedAt: string; shardCount: number; shards: Shard[] }

const maxShards = 1024

function integer(value: unknown, min: number, max: number): value is number {
  return typeof value === 'number' && Number.isSafeInteger(value) && value >= min && value <= max
}

export function parseShardSnapshot(value: unknown) {
  if (!value || typeof value !== 'object' || !('shardCount' in value) || !('shards' in value)) return null
  const { shardCount, shards } = value
  if (!integer(shardCount, 1, maxShards) || !Array.isArray(shards) || !shards.length || shards.length > shardCount) return null

  const ids = new Set<number>()
  const rows: Shard[] = []
  for (const shard of shards) {
    if (!shard || typeof shard !== 'object') return null
    const { id, connected, latencyMs, servers } = shard
    if (!integer(id, 0, shardCount - 1) || ids.has(id) || typeof connected !== 'boolean'
      || (latencyMs !== null && (!connected || !integer(latencyMs, 0, 60_000))) || !integer(servers, 0, 10_000_000)) return null
    ids.add(id)
    rows.push({ id, connected, latencyMs, servers })
  }
  return { shardCount, shards: rows.sort((a, b) => a.id - b.id) }
}

export function shardForServer(value: string, shardCount: number) {
  const id = value.trim()
  if (!/^[1-9]\d{16,19}$/.test(id) || !integer(shardCount, 1, maxShards)) return null
  const snowflake = BigInt(id)
  if (snowflake > (1n << 64n) - 1n) return null
  return Number((snowflake >> 22n) % BigInt(shardCount))
}

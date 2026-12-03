import { timingSafeEqual } from 'node:crypto'
import { readJson } from '@/lib/status/config'
import { saveShardSnapshot, shardStatusSecret } from '@/lib/status/shard-database'
import { parseShardSnapshot } from '@/lib/status/shards'

export const runtime = 'nodejs'
const headers = { 'Cache-Control': 'no-store' }

export async function POST(request: Request) {
  const secret = shardStatusSecret()
  const credential = request.headers.get('authorization')
  if (!secret || !credential || !/^Bearer [a-f0-9]{64}$/i.test(credential)
    || !timingSafeEqual(Buffer.from(credential.slice(7)), Buffer.from(secret))) {
    return new Response(null, { status: 401, headers })
  }

  const snapshot = parseShardSnapshot(await readJson(new Response(request.body, { headers: request.headers }), 128_000).catch(() => null))
  if (!snapshot) return new Response(null, { status: 400, headers })

  try {
    const saved = await saveShardSnapshot(snapshot, AbortSignal.any([request.signal, AbortSignal.timeout(3_000)]))
    return new Response(null, { status: saved ? 204 : 503, headers })
  } catch {
    return new Response(null, { status: 503, headers })
  }
}

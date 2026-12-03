import { readShardReport } from '@/lib/status/shard-database'
import { statusHistory } from '@/lib/status/history'
import { sampleStatus } from '@/lib/status/probes'

export const runtime = 'nodejs'

export async function GET() {
  const [sample, history, shards] = await Promise.all([sampleStatus(), statusHistory(), readShardReport()])
  return Response.json({ sample, history, shards }, {
    headers: { 'Cache-Control': 'no-store' },
  })
}

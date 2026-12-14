import { readShardReport } from '@/lib/status/shard-database'
import { statusHistory } from '@/lib/status/history'
import { sampleStatus } from '@/lib/status/probes'
import { lavalinkFromWorker, publicShardReport } from '@/lib/status/shards'

export const runtime = 'nodejs'

export async function GET() {
  const [measured, history, report] = await Promise.all([sampleStatus(), statusHistory(), readShardReport()])
  const sample = { ...measured, services: { ...measured.services, lavalink: lavalinkFromWorker(measured.services.lavalink, report) } }
  return Response.json({ sample, history, shards: publicShardReport(report) }, {
    headers: { 'Cache-Control': 'no-store' },
  })
}

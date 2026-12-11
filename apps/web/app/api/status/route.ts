import { readShardReport } from '@/lib/status/shard-database'
import { statusHistory } from '@/lib/status/history'
import { sampleStatus } from '@/lib/status/probes'
import { lavalinkFromWorker } from '@/lib/status/shards'

export const runtime = 'nodejs'

export async function GET() {
  const [measured, history, report] = await Promise.all([sampleStatus(), statusHistory(), readShardReport()])
  const sample = { ...measured, services: { ...measured.services, lavalink: lavalinkFromWorker(measured.services.lavalink, report) } }
  // The member total is for the owner's dashboard only, not the public status page.
  const shards = { ...report }
  if ('reach' in shards) delete shards.reach
  return Response.json({ sample, history, shards }, {
    headers: { 'Cache-Control': 'no-store' },
  })
}

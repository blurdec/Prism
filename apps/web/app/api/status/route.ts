import { readShardReport } from '@/lib/status/shard-database'
import { statusHistory } from '@/lib/status/history'
import { sampleStatus } from '@/lib/status/probes'

export const runtime = 'nodejs'

export async function GET() {
  const [sample, history, report] = await Promise.all([sampleStatus(), statusHistory(), readShardReport()])
  // The member total is for the owner's dashboard only, not the public status page.
  const shards = 'reach' in report ? (({ reach: _reach, ...rest }) => rest)(report) : report
  return Response.json({ sample, history, shards }, {
    headers: { 'Cache-Control': 'no-store' },
  })
}

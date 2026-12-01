import { statusHistory } from '@/lib/status/history'
import { sampleStatus } from '@/lib/status/probes'

export const runtime = 'nodejs'

export async function GET() {
  const [sample, history] = await Promise.all([sampleStatus(), statusHistory()])
  return Response.json({ sample, history }, {
    headers: { 'Cache-Control': 'no-store' },
  })
}

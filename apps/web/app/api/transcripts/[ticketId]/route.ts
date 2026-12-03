import type { NextRequest } from 'next/server'
import { dashboardConfig } from '@/lib/dashboard/config'
import { readTranscript } from '@/lib/community/database'
import { parseTranscript, verifyTranscriptLink } from '@/lib/community/tickets'

export const runtime = 'nodejs'

const headers = { 'Cache-Control': 'no-store, private', 'Referrer-Policy': 'no-referrer', 'X-Robots-Tag': 'noindex, nofollow', 'X-Content-Type-Options': 'nosniff' }
const missing = () => Response.json({ error: 'This transcript link has expired or does not exist.' }, { status: 404, headers })

// Private transcripts are served only through a dashboard-issued link that expires after 60 seconds.
export async function GET(request: NextRequest, { params }: { params: Promise<{ ticketId: string }> }) {
  const config = dashboardConfig()
  if (!config) return Response.json({ error: 'Transcripts are not configured.' }, { status: 503, headers })
  const { ticketId } = await params
  const link = verifyTranscriptLink(config.sessionSecret, ticketId, request.nextUrl.searchParams)
  if (!link) return missing()
  try {
    const transcript = parseTranscript(await readTranscript(config, link.guildId, link.ticketId))
    return transcript ? Response.json(transcript, { headers }) : missing()
  } catch {
    return Response.json({ error: 'Could not load the transcript. Try again.' }, { status: 502, headers })
  }
}

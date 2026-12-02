import type { NextRequest } from 'next/server'
import { handleEmbedRequest } from '@/lib/embeds/http'

export const runtime = 'nodejs'

export function GET(request: NextRequest) {
  return handleEmbedRequest(request, 'channels')
}

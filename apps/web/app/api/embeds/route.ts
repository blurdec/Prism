import type { NextRequest } from 'next/server'
import { handleEmbedRequest } from '@/lib/embeds/http'

export const runtime = 'nodejs'
export const maxDuration = 30

export function GET(request: NextRequest) {
  return handleEmbedRequest(request, 'read')
}

export function PUT(request: NextRequest) {
  return handleEmbedRequest(request, 'save')
}

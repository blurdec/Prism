import type { NextRequest } from 'next/server'
import { createSettingsRateLimiter } from '@/lib/dashboard/settings-request'
import { fail, json } from '@/lib/safety/request'
import { readOwner } from '@/lib/premium/owner'
import { ordersToReview, reviewOrder } from '@/lib/premium/orders'

// Prism owners only (PRISM_OWNER_IDS): PromptPay slips waiting for review, and approve or reject.
export const runtime = 'nodejs'
const limiter = createSettingsRateLimiter(60, 60_000, 64)
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/

export async function GET(request: NextRequest) {
  const owner = await readOwner(request)
  if (!owner) return fail(404, 'Not found.')
  try {
    return json({ orders: await ordersToReview(owner.config) })
  } catch {
    return fail(502, 'Could not read payments. Try again.')
  }
}

export async function POST(request: NextRequest) {
  const owner = await readOwner(request)
  if (!owner) return fail(404, 'Not found.')
  if (request.headers.get('origin') !== owner.config.origin) return fail(403, 'Request origin could not be verified.')
  const retry = limiter(owner.ownerId)
  if (retry !== null) return fail(429, 'Too many requests. Try again shortly.', retry)
  const body = await request.json().catch(() => null) as { orderId?: unknown; approve?: unknown; note?: unknown } | null
  const note = typeof body?.note === 'string' ? body.note.trim().slice(0, 300) || null : null
  if (!body || typeof body.orderId !== 'string' || !uuid.test(body.orderId) || typeof body.approve !== 'boolean') return fail(400, 'Invalid request.')
  try {
    const result = await reviewOrder(owner.config, body.orderId, owner.ownerId, body.approve, note)
    return result ? json(result) : fail(409, 'This order was already reviewed.')
  } catch {
    return fail(502, 'Could not save. Try again.')
  }
}

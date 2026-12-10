import type { NextRequest } from 'next/server'
import { createSettingsRateLimiter } from '@/lib/dashboard/settings-request'
import { authorize, fail, json } from '@/lib/safety/request'
import { isRecord } from '@/lib/community/settings'
import { limitsFor } from '@/lib/premium/plans'
import { premiumStatus, startTrial } from '@/lib/premium/server'
import { attachSlip, createOrder, maxSlipBytes, openOrder, paymentsOpen, qrFor, readSlip, type Order } from '@/lib/premium/orders'

// Prism Premium for one server, for server managers (Manage Server) because it applies to the whole server.
// GET: status, limits and any open PromptPay order (with its QR).
// POST { action: 'trial' }: the 30-day free trial, once per server.
// POST { action: 'order', plan }: a PromptPay order; { action: 'slip', orderId, image }: its payment slip, for review.
export const runtime = 'nodejs'
const reads = createSettingsRateLimiter(30, 60_000, 1024)
const writes = createSettingsRateLimiter(8, 60_000, 1024)
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/

async function withQr(order: Order | null) {
  if (!order) return null
  return { ...order, qr: order.status === 'awaiting_slip' ? await qrFor(order.amountSatang) : null }
}

export async function GET(request: NextRequest) {
  const auth = await authorize(request, false, reads)
  if (auth instanceof Response) return auth
  try {
    const status = await premiumStatus(auth.config, auth.guildId)
    const order = paymentsOpen() ? await openOrder(auth.config, auth.guildId).catch(() => null) : null
    return json({ ...status, limits: limitsFor(status.active), payments: paymentsOpen(), order: await withQr(order) })
  } catch {
    return fail(502, 'Could not read this server’s Premium status. Try again.')
  }
}

function problem(changes: unknown) {
  if (!isRecord(changes)) return 'Invalid request.'
  if (changes.action === 'trial') return Object.keys(changes).length === 1 ? null : 'Invalid request.'
  if (changes.action === 'order') return (changes.plan === 'monthly' || changes.plan === 'yearly') && Object.keys(changes).length === 2 ? null : 'Choose monthly or yearly.'
  if (changes.action === 'slip') {
    if (typeof changes.orderId !== 'string' || !uuid.test(changes.orderId)) return 'Invalid order.'
    return readSlip(changes.image) ? null : 'Upload the slip as a PNG, JPEG or WebP image up to 2 MB.'
  }
  return 'Invalid request.'
}

export async function POST(request: NextRequest) {
  const auth = await authorize(request, true, writes, Math.ceil(maxSlipBytes * 4 / 3) + 4096, problem)
  if (auth instanceof Response) return auth
  const changes = auth.changes as Record<string, unknown>
  try {
    if (changes.action === 'trial') {
      const started = await startTrial(auth.config, auth.guildId, auth.guildName, auth.viewer.id)
      if (!started) return fail(409, 'This server has already used its free trial.')
      return json({ ...started, limits: limitsFor(true) })
    }
    if (!paymentsOpen()) return fail(503, 'PromptPay payments are not set up yet.')
    if (changes.action === 'order') {
      const created = await createOrder(auth.config, auth.guildId, auth.guildName, auth.viewer.id, changes.plan as 'monthly' | 'yearly')
      if ('error' in created) return fail(409, created.error === 'open' ? 'This server already has orders waiting. Pay or wait for review first.' : 'Try again in a moment.')
      return json({ order: await withQr(created.order) })
    }
    const order = await attachSlip(auth.config, auth.guildId, changes.orderId as string, readSlip(changes.image)!)
    if (!order) return fail(409, 'This order has expired or was already reviewed. Create a new one.')
    return json({ order: await withQr(order) })
  } catch {
    return fail(502, 'Could not save. Try again.')
  }
}

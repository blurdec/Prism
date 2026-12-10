import 'server-only'
import { randomInt } from 'node:crypto'
import QRCode from 'qrcode'
import type { DashboardConfig } from '@/lib/dashboard/config'
import { database } from '@/lib/dashboard/database'
import { premiumPrice } from './plans'
import { promptPayId, promptPayPayload } from './promptpay'

// Premium paid by PromptPay. A server manager creates an order (a QR for the plan price plus a few satang so each
// open order has its own amount), pays it in their bank app, and uploads the slip. A Prism owner (PRISM_OWNER_IDS)
// checks the slip against the bank account and approves, which extends Premium. The slip image is erased on review.

export type Plan = 'monthly' | 'yearly'
export const planDays: Record<Plan, number> = { monthly: 30, yearly: 365 }
export const orderTtlHours = 24
const maxOpenPerGuild = 2

export const paymentId = () => promptPayId(process.env.PRISM_PROMPTPAY_ID)
export const paymentsOpen = () => paymentId() !== null

export function ownerIds() {
  return new Set((process.env.PRISM_OWNER_IDS ?? '').split(',').map(id => id.trim()).filter(id => /^\d{17,20}$/.test(id)))
}

export type Order = {
  id: string; guildId: string; plan: Plan; days: number; amountSatang: number
  status: 'awaiting_slip' | 'review' | 'approved' | 'rejected' | 'expired'; createdAt: string; note: string | null
}
type Row = { id: string; guildId: string; plan: Plan; days: number; amountSatang: number; status: Order['status']; createdAt: Date; note: string | null }
const order = (row: Row): Order => ({ ...row, createdAt: row.createdAt.toISOString() })
const columns = (sql: ReturnType<typeof database>) => sql`id, guild_id as "guildId", plan, days, amount_satang as "amountSatang", status, created_at as "createdAt", note`

export async function qrFor(amountSatang: number) {
  const id = paymentId()
  if (!id) return null
  const payload = promptPayPayload(id, amountSatang)
  return { payload, svg: await QRCode.toString(payload, { type: 'svg', margin: 1, errorCorrectionLevel: 'M', color: { dark: '#0b0f1e', light: '#ffffff' } }) }
}

async function expireOld(sql: ReturnType<typeof database>) {
  await sql`update prism_community.premium_orders set status = 'expired'
    where status = 'awaiting_slip' and created_at < now() - ${orderTtlHours}::int * interval '1 hour'`
}

/** The newest order this server has not finished, if any. */
export async function openOrder(config: DashboardConfig, guildId: string) {
  const sql = database(config)
  await expireOld(sql)
  const [row] = await sql<Row[]>`select ${columns(sql)} from prism_community.premium_orders
    where guild_id = ${guildId} and status in ('awaiting_slip', 'review') order by created_at desc limit 1`
  return row ? order(row) : null
}

export async function createOrder(config: DashboardConfig, guildId: string, guildName: string, userId: string, plan: Plan) {
  const sql = database(config)
  await expireOld(sql)
  await sql`insert into prism.guilds (guild_id, name) values (${guildId}, ${guildName.slice(0, 100) || guildId}) on conflict (guild_id) do nothing`
  const [count] = await sql<{ open: number }[]>`select count(*)::int as open from prism_community.premium_orders
    where guild_id = ${guildId} and status in ('awaiting_slip', 'review')`
  if ((count?.open ?? 0) >= maxOpenPerGuild) return { error: 'open' as const }
  const base = premiumPrice[plan] * 100
  // A random 1–99 satang makes each open amount unique; retry on the rare clash with another open order.
  for (let attempt = 0; attempt < 8; attempt++) {
    const amount = base + randomInt(1, 100)
    const [row] = await sql<Row[]>`insert into prism_community.premium_orders (guild_id, user_id, plan, days, amount_satang)
      values (${guildId}, ${userId}, ${plan}, ${planDays[plan]}, ${amount}) on conflict do nothing returning ${columns(sql)}`
    if (row) return { order: order(row) }
  }
  return { error: 'busy' as const }
}

const imageTypes = { 'image/png': [0x89, 0x50, 0x4e, 0x47], 'image/jpeg': [0xff, 0xd8, 0xff], 'image/webp': [0x52, 0x49, 0x46, 0x46] } as const
export type SlipType = keyof typeof imageTypes
export const maxSlipBytes = 2_000_000

/** A data: URL of a PNG, JPEG or WebP image, checked by its first bytes. */
export function readSlip(value: unknown): { type: SlipType; bytes: Buffer } | null {
  if (typeof value !== 'string' || value.length > Math.ceil(maxSlipBytes * 4 / 3) + 40) return null
  const match = /^data:(image\/(?:png|jpeg|webp));base64,([A-Za-z0-9+/]+={0,2})$/.exec(value)
  if (!match) return null
  const type = match[1] as SlipType
  const bytes = Buffer.from(match[2] ?? '', 'base64')
  if (!bytes.length || bytes.length > maxSlipBytes || !imageTypes[type].every((byte, index) => bytes[index] === byte)) return null
  if (type === 'image/webp' && bytes.subarray(8, 12).toString('latin1') !== 'WEBP') return null
  return { type, bytes }
}

export async function attachSlip(config: DashboardConfig, guildId: string, orderId: string, slip: { type: SlipType; bytes: Buffer }) {
  const sql = database(config)
  const [row] = await sql<Row[]>`update prism_community.premium_orders
    set slip = ${slip.bytes}, slip_type = ${slip.type}, slip_at = now(), status = 'review'
    where id = ${orderId} and guild_id = ${guildId} and status in ('awaiting_slip', 'review')
      and created_at > now() - ${orderTtlHours}::int * interval '1 hour'
    returning ${columns(sql)}`
  return row ? order(row) : null
}

// ---- Owner review ----

export type ReviewItem = Order & { guildName: string; userId: string; slipAt: string | null; slip: string | null }

export async function ordersToReview(config: DashboardConfig) {
  const sql = database(config)
  await expireOld(sql)
  const rows = await sql<(Row & { guildName: string; userId: string; slipAt: Date | null; slip: Buffer | null; slipType: string | null })[]>`
    select o.id, o.guild_id as "guildId", o.plan, o.days, o.amount_satang as "amountSatang", o.status, o.created_at as "createdAt", o.note,
      g.name as "guildName", o.user_id as "userId", o.slip_at as "slipAt", o.slip, o.slip_type as "slipType"
    from prism_community.premium_orders o join prism.guilds g using (guild_id)
    where o.status = 'review' order by o.slip_at limit 50`
  return rows.map(({ slip, slipType, slipAt, ...row }): ReviewItem => ({
    ...order(row), guildName: row.guildName, userId: row.userId, slipAt: slipAt?.toISOString() ?? null,
    slip: slip && slipType ? `data:${slipType};base64,${slip.toString('base64')}` : null,
  }))
}

/** Approve extends Premium from now, or from its current end if still active. Both erase the slip image. */
export async function reviewOrder(config: DashboardConfig, orderId: string, ownerId: string, approve: boolean, note: string | null) {
  const sql = database(config)
  return sql.begin(async tx => {
    const [row] = await tx<{ guildId: string; days: number }[]>`update prism_community.premium_orders
      set status = ${approve ? 'approved' : 'rejected'}, reviewed_by = ${ownerId}, reviewed_at = now(), note = ${note}, slip = null
      where id = ${orderId} and status = 'review' returning guild_id as "guildId", days`
    if (!row) return null
    if (!approve) return { guildId: row.guildId, expiresAt: null }
    const [premium] = await tx<{ expiresAt: Date }[]>`
      insert into prism_community.premium (guild_id, status, expires_at, started_by)
      values (${row.guildId}, 'active', now() + ${row.days}::int * interval '1 day', ${ownerId})
      on conflict (guild_id) do update set status = 'active', updated_at = now(),
        expires_at = greatest(prism_community.premium.expires_at, now()) + ${row.days}::int * interval '1 day'
      returning expires_at as "expiresAt"`
    return { guildId: row.guildId, expiresAt: premium?.expiresAt.toISOString() ?? null }
  })
}

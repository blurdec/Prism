import 'server-only'
import { database } from '@/lib/dashboard/database'
import type { DashboardConfig } from '@/lib/dashboard/config'
import { isGreetingKind, parseDelivery, parseGreeting, type DeliveryOutcome, type Greeting, type GreetingDelivery, type GreetingKind } from './template'

export async function readGreetings(config: DashboardConfig, guildId: string, kind?: GreetingKind) {
  const sql = database(config)
  const rows = await sql<{ settings: unknown }[]>`
    select settings from prism_greetings.rules where guild_id = ${guildId}
    ${kind ? sql`and kind = ${kind}` : sql``}
  `
  return rows.map(row => parseGreeting(row.settings)).filter(rule => rule !== null)
}

export async function saveGreeting(config: DashboardConfig, guildId: string, settings: Greeting) {
  const sql = database(config)
  await sql`
    insert into prism_greetings.rules (guild_id, kind, settings)
    values (${guildId}, ${settings.kind}, ${sql.json(settings)})
    on conflict (guild_id, kind) do update set settings = excluded.settings
  `
}

export async function recordGreetingDelivery(config: DashboardConfig, guildId: string, kind: GreetingKind, outcome: DeliveryOutcome) {
  const sql = database(config)
  const delivery: GreetingDelivery = { at: new Date().toISOString(), outcome }
  await sql`
    update prism_greetings.rules set last_delivery = ${sql.json(delivery)}
    where guild_id = ${guildId} and kind = ${kind}
  `.signal(AbortSignal.timeout(2_500))
}

export async function readGreetingDeliveries(config: DashboardConfig, guildId: string) {
  const rows = await database(config)<{ kind: string; last_delivery: unknown }[]>`
    select kind, last_delivery from prism_greetings.rules where guild_id = ${guildId} and last_delivery is not null
  `.signal(AbortSignal.timeout(3_000))
  const deliveries: Partial<Record<GreetingKind, GreetingDelivery>> = {}
  for (const row of rows) {
    const delivery = parseDelivery(row.last_delivery)
    if (delivery && isGreetingKind(row.kind)) deliveries[row.kind] = delivery
  }
  return deliveries
}

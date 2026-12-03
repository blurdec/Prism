import 'server-only'
import { database } from '@/lib/dashboard/database'
import type { DashboardConfig } from '@/lib/dashboard/config'
import { parseGreeting, type Greeting, type GreetingKind } from './template'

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

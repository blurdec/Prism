import 'server-only'
import { database } from '@/lib/dashboard/database'
import { reserveChannelRename } from '@/lib/dashboard/channel-cooldown'
import type { DashboardConfig } from '@/lib/dashboard/config'
import { isRecord } from '@/lib/notifications/template'
import type { Runtime } from './runtime'
import { channelRenameLockKey, renameChannelTypes } from './channel-rename-access'
import { parseShop, shopIsOpen, type Shop, type ShopView } from './shop'

const timeout = () => AbortSignal.timeout(4000)

export async function readShop(config: DashboardConfig, guildId: string) {
  const [row] = await database(config)<ShopView[]>`
    select rule, state, issue, checked_at as "checkedAt" from prism_community.shop_status where guild_id = ${guildId}
  `.signal(timeout())
  return row ?? null
}

export class ShopChannelConflictError extends Error {}

export async function saveShop(config: DashboardConfig, guildId: string, guildName: string, rule: Shop) {
  return database(config).begin(async sql => {
    await sql`select pg_advisory_xact_lock(hashtextextended(${channelRenameLockKey(guildId)}::text, 0))`.signal(timeout())
    if (rule.enabled) {
      const [conflict] = await sql`
        select 1 from prism_community.discord_counters where guild_id = ${guildId} and channel_id = ${rule.channelId} and enabled
      `.signal(timeout())
      if (conflict) throw new ShopChannelConflictError('Choose a channel without an active Discord Counter.')
    }

    const [saved] = await sql`
      with guild as (
        insert into prism.guilds (guild_id, name) values (${guildId}, ${guildName.slice(0, 100) || guildId})
        on conflict (guild_id) do nothing
      )
      insert into prism_community.shop_status (guild_id, enabled, rule)
      values (${guildId}, ${rule.enabled}, ${sql.json(rule)}::jsonb)
      on conflict (guild_id) do update set enabled = excluded.enabled, rule = excluded.rule, checked_at = null,
        state = null, issue = null, next_check = now(), lease_until = null
      where prism_community.shop_status.lease_until is null or prism_community.shop_status.lease_until <= now()
      returning guild_id
    `.signal(timeout())
    return !!saved
  })
}

export async function syncShopStatuses(rt: Runtime) {
  const sql = database(rt.config)
  const rows = await sql<{ guildId: string; rule: unknown; lease: string }[]>`
    with due as (
      select guild_id from prism_community.shop_status where enabled and next_check <= now()
        and (lease_until is null or lease_until <= now())
      order by next_check, guild_id limit 5 for update skip locked
    )
    update prism_community.shop_status as shop set lease_until = now() + interval '45 seconds'
    from due where shop.guild_id = due.guild_id
    returning shop.guild_id as "guildId", shop.rule, shop.lease_until::text as lease
  `.signal(timeout())

  const processed = await Promise.allSettled(rows.map(async row => {
    const rule = parseShop(row.rule)
    let state: ShopView['state'] = null
    let issue = null
    let retry = 60
    try {
      if (!rule?.enabled) throw new Error('Schedule is unavailable.')
      const path = '/channels/' + rule.channelId
      const read = await rt.discord(path)
      const channel: unknown = read.ok ? await read.json() : null
      if (!read.ok) await read.body?.cancel().catch(() => {})
      if (!isRecord(channel) || channel.guild_id !== row.guildId || channel.id !== rule.channelId
        || typeof channel.type !== 'number' || !renameChannelTypes.includes(channel.type)) {
        throw new Error('The Discord channel is unavailable.')
      }
      const open = shopIsOpen(rule, new Date())
      const name = open ? rule.openName : rule.closedName
      if (channel.name !== name) {
        if (!await reserveChannelRename(rule.channelId)) throw new Error('Waiting for the 10-minute channel rename cooldown.')
        const response = await rt.discord(path, {
          method: 'PATCH', headers: { 'Content-Type': 'application/json', 'X-Audit-Log-Reason': 'Prism%20shop%20schedule' },
          body: JSON.stringify({ name }),
        })
        await response.body?.cancel().catch(() => {})
        if (response.status === 429) {
          const seconds = Number(response.headers.get('retry-after'))
          retry = Number.isFinite(seconds) && seconds > 0 ? Math.max(600, Math.min(86_400, Math.ceil(seconds))) : 600
          throw new Error('Discord is rate-limiting channel renames.')
        }
        if (!response.ok) throw new Error('Discord rejected the rename. Check Prism’s channel permissions.')
      }
      state = open ? 'open' : 'closed'
    } catch (error) {
      issue = error instanceof Error && [
        'Schedule is unavailable.', 'The Discord channel is unavailable.', 'Waiting for the 10-minute channel rename cooldown.',
        'Discord is rate-limiting channel renames.', 'Discord rejected the rename. Check Prism’s channel permissions.',
      ].includes(error.message) ? error.message : 'Could not verify the shop status.'
    }
    await sql`
      update prism_community.shop_status set next_check = now() + make_interval(secs => ${retry}::int),
        lease_until = null, checked_at = now(), state = coalesce(${state}, state), issue = ${issue}
      where guild_id = ${row.guildId} and lease_until = ${row.lease}::timestamptz
    `.signal(timeout())
    return state !== null
  }))
  return processed.filter(result => result.status === 'fulfilled' && result.value).length
}

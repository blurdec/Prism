import 'server-only'
import type { ISql } from 'postgres'
import type { DashboardConfig } from '@/lib/dashboard/config'
import { database } from '@/lib/dashboard/database'
import type { AutoDeleteRule } from './settings'

// Wave 3 storage: Shards (prism.wallets + prism.transactions), Profiles and Facets, Chambers, Starboard,
// scheduled messages and reminders, and Anti-nuke events (prism.audit_logs). Every query is scoped by guild.

const timeout = (ms = 3_000) => AbortSignal.timeout(ms)
const guildName = (name: string, id: string) => name.slice(0, 100) || id

// ---------- Shards ----------

export type ShardGuard =
  | { kind: 'daily'; day: string }
  | { kind: 'work'; cooldownMinutes: number }
  | { kind: 'stake'; stake: number }
  | { kind: 'adjust' }

export type ShardResult =
  | { status: 'ok' | 'duplicate'; amount: number; balance: number }
  | { status: 'cooldown'; balance: number; availableAt: string }
  | { status: 'insufficient'; balance: number }

export type ShardChange = { userId: string; type: string; amount: number; key: string; actorId: string | null; details?: Record<string, unknown>; guard: ShardGuard }

// One atomic change to a member's Shards. The wallet row is locked first, so concurrent commands for the same
// member run one after another; the idempotency key is unique per server, so a retried request returns the
// first result instead of paying twice. The balance can never go below zero.
export async function applyShards(config: DashboardConfig, guildId: string, name: string, change: ShardChange): Promise<ShardResult> {
  const sql = database(config)
  return sql.begin(async tx => {
    await tx`insert into prism.guilds (guild_id, name) values (${guildId}, ${guildName(name, guildId)}) on conflict (guild_id) do nothing`
    await tx`insert into prism.wallets (guild_id, user_id) values (${guildId}, ${change.userId}) on conflict (guild_id, user_id) do nothing`
    const [wallet] = await tx<{ balance: string; last_daily: string | null; work_ready_at: string | null }[]>`
      select balance::text, last_daily::text,
        (last_work_at + make_interval(mins => ${change.guard.kind === 'work' ? change.guard.cooldownMinutes : 0}::int))::text as work_ready_at
      from prism.wallets where guild_id = ${guildId} and user_id = ${change.userId} for update
    `
    const balance = Number(wallet!.balance)
    const [prior] = await tx<{ amount: string; balance_after: string | null }[]>`
      select amount::text, balance_after::text from prism.transactions where guild_id = ${guildId} and idempotency_key = ${change.key}
    `
    if (prior) return { status: 'duplicate', amount: Number(prior.amount), balance: Number(prior.balance_after ?? balance) }
    const guard = change.guard
    if (guard.kind === 'daily' && wallet!.last_daily && wallet!.last_daily >= guard.day) {
      const [row] = await tx<{ next: string }[]>`select ((${guard.day}::date + 1)::timestamp at time zone 'Asia/Bangkok')::text as next`
      return { status: 'cooldown', balance, availableAt: new Date(row!.next).toISOString() }
    }
    if (guard.kind === 'work' && wallet!.work_ready_at && Date.parse(wallet!.work_ready_at) > Date.now())
      return { status: 'cooldown', balance, availableAt: new Date(wallet!.work_ready_at).toISOString() }
    if (guard.kind === 'stake' && balance < guard.stake) return { status: 'insufficient', balance }
    if (balance + change.amount < 0) return { status: 'insufficient', balance }
    const [updated] = await tx<{ balance: string }[]>`
      update prism.wallets set balance = balance + ${change.amount}, updated_at = now(),
        last_daily = case when ${guard.kind === 'daily'} then ${guard.kind === 'daily' ? guard.day : null}::date else last_daily end,
        last_work_at = case when ${guard.kind === 'work'} then now() else last_work_at end
      where guild_id = ${guildId} and user_id = ${change.userId} and balance + ${change.amount} >= 0
      returning balance::text
    `
    if (!updated) return { status: 'insufficient', balance }
    await tx`
      insert into prism.transactions (guild_id, user_id, type, amount, idempotency_key, balance_after, actor_id, details)
      values (${guildId}, ${change.userId}, ${change.type}, ${change.amount}, ${change.key}, ${updated.balance}::bigint, ${change.actorId},
        ${tx.json((change.details ?? {}) as never)}::jsonb)
    `
    return { status: 'ok', amount: change.amount, balance: Number(updated.balance) }
  })
}

export type TransferResult = { status: 'ok' | 'duplicate'; balance: number } | { status: 'insufficient'; balance: number }

// Moves Shards between two members in one transaction. Both wallets are locked in a fixed order so two opposite
// transfers cannot deadlock; the key is recorded on both sides (":out" and ":in"), so a retried command pays once.
export async function transferShards(config: DashboardConfig, guildId: string, name: string,
  transfer: { fromId: string; toId: string; amount: number; key: string }): Promise<TransferResult> {
  const sql = database(config)
  return sql.begin(async tx => {
    await tx`insert into prism.guilds (guild_id, name) values (${guildId}, ${guildName(name, guildId)}) on conflict (guild_id) do nothing`
    for (const userId of [transfer.fromId, transfer.toId].sort()) {
      await tx`insert into prism.wallets (guild_id, user_id) values (${guildId}, ${userId}) on conflict (guild_id, user_id) do nothing`
      await tx`select 1 from prism.wallets where guild_id = ${guildId} and user_id = ${userId} for update`
    }
    const [prior] = await tx<{ balance_after: string | null }[]>`
      select balance_after::text from prism.transactions where guild_id = ${guildId} and idempotency_key = ${transfer.key + ':out'}
    `
    const [from] = await tx<{ balance: string }[]>`select balance::text from prism.wallets where guild_id = ${guildId} and user_id = ${transfer.fromId}`
    if (prior) return { status: 'duplicate', balance: Number(prior.balance_after ?? from!.balance) }
    if (Number(from!.balance) < transfer.amount) return { status: 'insufficient', balance: Number(from!.balance) }
    const [sent] = await tx<{ balance: string }[]>`
      update prism.wallets set balance = balance - ${transfer.amount}, updated_at = now()
      where guild_id = ${guildId} and user_id = ${transfer.fromId} returning balance::text
    `
    const [received] = await tx<{ balance: string }[]>`
      update prism.wallets set balance = balance + ${transfer.amount}, updated_at = now()
      where guild_id = ${guildId} and user_id = ${transfer.toId} returning balance::text
    `
    await tx`
      insert into prism.transactions (guild_id, user_id, type, amount, idempotency_key, balance_after, actor_id, details) values
        (${guildId}, ${transfer.fromId}, 'pay', ${-transfer.amount}, ${transfer.key + ':out'}, ${sent!.balance}::bigint, ${transfer.fromId}, ${tx.json({ to: transfer.toId })}::jsonb),
        (${guildId}, ${transfer.toId}, 'pay', ${transfer.amount}, ${transfer.key + ':in'}, ${received!.balance}::bigint, ${transfer.fromId}, ${tx.json({ from: transfer.fromId })}::jsonb)
    `
    return { status: 'ok', balance: Number(sent!.balance) }
  })
}

/** The top 10 wallets with member IDs, for /leaderboard inside the server (mentions never ping). */
export async function readShardLeaders(config: DashboardConfig, guildId: string) {
  const sql = database(config)
  const rows = await sql<{ userId: string; balance: string }[]>`
    select user_id as "userId", balance::text from prism.wallets
    where guild_id = ${guildId} and balance > 0 order by balance desc, user_id limit 10
  `.signal(timeout())
  return rows.map(row => ({ userId: row.userId, balance: Number(row.balance) }))
}

// ---------- Cards ----------

export type CardDraw = { userId: string; key: string; pack: string; price: number; card: { id: string; name: string; rarity: string } }
export type CardDrawResult =
  | { status: 'ok' | 'duplicate'; cardId: string; copies: number; balance: number }
  | { status: 'insufficient'; balance: number }

// Pays for one card and stores it in a single transaction. The interaction id is the idempotency key, so a retried
// command returns the first card instead of charging twice. prism.cards gets the catalog row on first use.
export async function drawCardForShards(config: DashboardConfig, guildId: string, name: string, draw: CardDraw): Promise<CardDrawResult> {
  const sql = database(config)
  return sql.begin(async tx => {
    await tx`insert into prism.guilds (guild_id, name) values (${guildId}, ${guildName(name, guildId)}) on conflict (guild_id) do nothing`
    await tx`insert into prism.wallets (guild_id, user_id) values (${guildId}, ${draw.userId}) on conflict (guild_id, user_id) do nothing`
    const [wallet] = await tx<{ balance: string }[]>`
      select balance::text from prism.wallets where guild_id = ${guildId} and user_id = ${draw.userId} for update
    `
    const copies = async (cardId: string) => {
      const [row] = await tx<{ copies: number }[]>`
        select count(*)::int as copies from prism.user_cards where guild_id = ${guildId} and user_id = ${draw.userId} and card_id = ${cardId}
      `
      return row?.copies ?? 0
    }
    const [prior] = await tx<{ balance_after: string | null; card_id: string | null }[]>`
      select balance_after::text, details->>'cardId' as card_id from prism.transactions where guild_id = ${guildId} and idempotency_key = ${draw.key}
    `
    if (prior?.card_id) return { status: 'duplicate', cardId: prior.card_id, copies: await copies(prior.card_id), balance: Number(prior.balance_after ?? wallet!.balance) }
    const [updated] = await tx<{ balance: string }[]>`
      update prism.wallets set balance = balance - ${draw.price}, updated_at = now()
      where guild_id = ${guildId} and user_id = ${draw.userId} and balance >= ${draw.price}
      returning balance::text
    `
    if (!updated) return { status: 'insufficient', balance: Number(wallet!.balance) }
    await tx`
      insert into prism.transactions (guild_id, user_id, type, amount, idempotency_key, balance_after, actor_id, details)
      values (${guildId}, ${draw.userId}, 'card_draw', ${-draw.price}, ${draw.key}, ${updated.balance}::bigint, ${draw.userId},
        ${tx.json({ cardId: draw.card.id, pack: draw.pack })}::jsonb)
    `
    await tx`
      insert into prism.cards (card_id, guild_id, name, rarity) values (${draw.card.id}, null, ${draw.card.name}, ${draw.card.rarity})
      on conflict (card_id) do nothing
    `
    await tx`insert into prism.user_cards (guild_id, user_id, card_id) values (${guildId}, ${draw.userId}, ${draw.card.id})`
    return { status: 'ok', cardId: draw.card.id, copies: await copies(draw.card.id), balance: Number(updated.balance) }
  })
}

export async function readCardInventory(config: DashboardConfig, guildId: string, userId: string) {
  const sql = database(config)
  const rows = await sql<{ cardId: string; copies: number }[]>`
    select card_id as "cardId", count(*)::int as copies from prism.user_cards
    where guild_id = ${guildId} and user_id = ${userId} group by card_id
  `.signal(timeout())
  return rows.map(row => ({ cardId: row.cardId, copies: row.copies }))
}

// ---------- Card trades ----------

type CatalogRow = { id: string; name: string; rarity: string }
export type CardTrade = {
  id: number; proposerId: string; targetId: string; giveCardId: string; wantCardId: string | null; shards: number
  status: 'pending' | 'accepted' | 'declined' | 'cancelled' | 'expired'; expiresAt: string
}
export type TradeOffer = { proposerId: string; targetId: string; give: CatalogRow; want: CatalogRow | null; shards: number; key: string }
export type TradeOfferResult = { status: 'ok' | 'duplicate'; trade: CardTrade } | { status: 'not_owned' } | { status: 'too_many' }
export type TradeDecision =
  | { status: 'accepted' | 'declined' | 'cancelled'; trade: CardTrade }
  | { status: 'closed' | 'expired' | 'forbidden'; trade: CardTrade }
  | { status: 'missing' }
  | { status: 'unavailable'; trade: CardTrade; side: 'give' | 'want' }
  | { status: 'insufficient'; trade: CardTrade; balance: number }

export const maxOpenTrades = 5
const tradeColumnList = `id::int, proposer_id as "proposerId", target_id as "targetId", give_card_id as "giveCardId",
  want_card_id as "wantCardId", shards::int, status, expires_at::text as "expiresAt"`

// An offer only checks that the proposer owns the card today; nothing is held. Accepting checks both sides again.
export async function createCardTrade(config: DashboardConfig, guildId: string, name: string, offer: TradeOffer): Promise<TradeOfferResult> {
  const sql = database(config)
  return sql.begin(async tx => {
    await tx`insert into prism.guilds (guild_id, name) values (${guildId}, ${guildName(name, guildId)}) on conflict (guild_id) do nothing`
    const [prior] = await tx<CardTrade[]>`select ${tx.unsafe(tradeColumnList)} from prism.card_trades where guild_id = ${guildId} and idempotency_key = ${offer.key}`
    if (prior) return { status: 'duplicate', trade: prior }
    const [owned] = await tx<{ count: number }[]>`
      select count(*)::int from prism.user_cards where guild_id = ${guildId} and user_id = ${offer.proposerId} and card_id = ${offer.give.id}`
    if (!owned?.count) return { status: 'not_owned' }
    const [open] = await tx<{ count: number }[]>`
      select count(*)::int from prism.card_trades where guild_id = ${guildId} and proposer_id = ${offer.proposerId} and status = 'pending' and expires_at > now()`
    if ((open?.count ?? 0) >= maxOpenTrades) return { status: 'too_many' }
    for (const card of [offer.give, offer.want]) if (card) await tx`
      insert into prism.cards (card_id, guild_id, name, rarity) values (${card.id}, null, ${card.name}, ${card.rarity}) on conflict (card_id) do nothing`
    const [trade] = await tx<CardTrade[]>`
      insert into prism.card_trades (guild_id, proposer_id, target_id, give_card_id, want_card_id, shards, idempotency_key)
      values (${guildId}, ${offer.proposerId}, ${offer.targetId}, ${offer.give.id}, ${offer.want?.id ?? null}, ${offer.shards}, ${offer.key})
      returning ${tx.unsafe(tradeColumnList)}`
    return { status: 'ok', trade: trade! }
  })
}

// Accept or decline once. The trade row is locked first, so two clicks run one after another and only the first
// changes anything. Accepting moves one copy of each card and the Shards in the same transaction, or nothing.
export async function decideCardTrade(config: DashboardConfig, guildId: string, tradeId: number, userId: string, decision: 'accept' | 'decline'): Promise<TradeDecision> {
  const sql = database(config)
  return sql.begin(async tx => {
    const [trade] = await tx<(CardTrade & { expired: boolean })[]>`
      select ${tx.unsafe(tradeColumnList)}, expires_at <= now() as expired from prism.card_trades where guild_id = ${guildId} and id = ${tradeId} for update`
    if (!trade) return { status: 'missing' }
    const { expired, ...plain } = trade
    if (userId !== trade.proposerId && userId !== trade.targetId) return { status: 'forbidden', trade: plain }
    if (trade.status !== 'pending') return { status: 'closed', trade: plain }
    const close = async (status: CardTrade['status']) => {
      await tx`update prism.card_trades set status = ${status}, decided_at = now(), decided_by = ${userId} where id = ${tradeId}`
      return { ...plain, status }
    }
    if (expired) return { status: 'expired', trade: await close('expired') }
    if (decision === 'decline') {
      const status = userId === trade.proposerId ? 'cancelled' : 'declined'
      return { status, trade: await close(status) }
    }
    if (userId !== trade.targetId) return { status: 'forbidden', trade: plain }

    const copyOf = async (owner: string, cardId: string) => {
      const [row] = await tx<{ id: string }[]>`
        select id::text from prism.user_cards where guild_id = ${guildId} and user_id = ${owner} and card_id = ${cardId} order by id limit 1 for update`
      return row?.id ?? null
    }
    const give = await copyOf(trade.proposerId, trade.giveCardId)
    if (!give) return { status: 'unavailable', side: 'give', trade: await close('cancelled') }
    const want = trade.wantCardId ? await copyOf(trade.targetId, trade.wantCardId) : null
    if (trade.wantCardId && !want) return { status: 'unavailable', side: 'want', trade: plain }

    if (trade.shards > 0) {
      // Lock both wallets in a fixed order so two crossing trades cannot deadlock.
      for (const member of [trade.proposerId, trade.targetId].sort()) {
        await tx`insert into prism.wallets (guild_id, user_id) values (${guildId}, ${member}) on conflict (guild_id, user_id) do nothing`
        await tx`select 1 from prism.wallets where guild_id = ${guildId} and user_id = ${member} for update`
      }
      const [paid] = await tx<{ balance: string }[]>`
        update prism.wallets set balance = balance - ${trade.shards}, updated_at = now()
        where guild_id = ${guildId} and user_id = ${trade.targetId} and balance >= ${trade.shards} returning balance::text`
      if (!paid) {
        const [wallet] = await tx<{ balance: string }[]>`select balance::text from prism.wallets where guild_id = ${guildId} and user_id = ${trade.targetId}`
        return { status: 'insufficient', trade: plain, balance: Number(wallet?.balance ?? 0) }
      }
      const [got] = await tx<{ balance: string }[]>`
        update prism.wallets set balance = balance + ${trade.shards}, updated_at = now()
        where guild_id = ${guildId} and user_id = ${trade.proposerId} returning balance::text`
      const details = tx.json({ tradeId, giveCardId: trade.giveCardId, wantCardId: trade.wantCardId })
      await tx`
        insert into prism.transactions (guild_id, user_id, type, amount, idempotency_key, balance_after, actor_id, details) values
          (${guildId}, ${trade.targetId}, 'card_trade', ${-trade.shards}, ${'trade:' + tradeId + ':pay'}, ${paid.balance}::bigint, ${userId}, ${details}::jsonb),
          (${guildId}, ${trade.proposerId}, 'card_trade', ${trade.shards}, ${'trade:' + tradeId + ':get'}, ${got!.balance}::bigint, ${userId}, ${details}::jsonb)`
    }
    await tx`update prism.user_cards set user_id = ${trade.targetId} where id = ${give}`
    if (want) await tx`update prism.user_cards set user_id = ${trade.proposerId} where id = ${want}`
    return { status: 'accepted', trade: await close('accepted') }
  })
}

export async function readWallet(config: DashboardConfig, guildId: string, userId: string) {
  const sql = database(config)
  const [row] = await sql<{ balance: string; rank: number | null }[]>`
    with ranked as (
      select user_id, balance, rank() over (order by balance desc)::int as rank from prism.wallets where guild_id = ${guildId} and balance > 0
    )
    select w.balance::text, r.rank from prism.wallets w left join ranked r on r.user_id = w.user_id
    where w.guild_id = ${guildId} and w.user_id = ${userId}
  `.signal(timeout())
  return { balance: Number(row?.balance ?? 0), rank: row?.rank ?? null }
}

// Leaderboard without identities, like Light: rank and balance only.
export async function readShardBoard(config: DashboardConfig, guildId: string) {
  const sql = database(config)
  const [rows, [summary]] = await Promise.all([
    sql<{ rank: number; balance: string }[]>`
      select (row_number() over (order by balance desc, user_id))::int as rank, balance::text
      from prism.wallets where guild_id = ${guildId} and balance > 0 order by balance desc, user_id limit 10
    `.signal(timeout()),
    sql<{ members: number; total: string }[]>`
      select count(*)::int as members, coalesce(sum(balance), 0)::text as total from prism.wallets where guild_id = ${guildId} and balance > 0
    `.signal(timeout()),
  ])
  return { top: rows, members: summary?.members ?? 0, total: summary?.total ?? '0' }
}

export type TransactionRow = { id: string; userId: string | null; type: string; amount: string; balanceAfter: string | null; actorId: string | null; createdAt: string }

export async function listTransactions(config: DashboardConfig, guildId: string, page: number, userId: string | null = null) {
  const sql = database(config)
  const size = 20
  const filter = () => userId ? sql`and user_id = ${userId}` : sql``
  const [rows, [count]] = await Promise.all([
    sql<TransactionRow[]>`
      select id::text, user_id as "userId", type, amount::text, balance_after::text as "balanceAfter", actor_id as "actorId", to_char(created_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"') as "createdAt"
      from prism.transactions where guild_id = ${guildId} ${filter()} order by id desc limit ${size} offset ${(page - 1) * size}
    `.signal(timeout()),
    sql<{ total: number }[]>`select count(*)::int as total from prism.transactions where guild_id = ${guildId} ${filter()}`.signal(timeout()),
  ])
  return { transactions: rows, total: count?.total ?? 0, page, pages: Math.max(1, Math.ceil((count?.total ?? 0) / size)) }
}

// ---------- Profiles and Facets ----------

export async function readProfile(config: DashboardConfig, guildId: string, userId: string) {
  const sql = database(config)
  const [row] = await sql<{ bio: string | null; facets: string[]; xp: string | null; level: number | null; balance: string | null }[]>`
    select
      (select bio from prism_community.member_profiles where guild_id = ${guildId} and user_id = ${userId}) as bio,
      coalesce((select array_agg(facet_id order by awarded_at) from prism_community.member_facets where guild_id = ${guildId} and user_id = ${userId}), '{}') as facets,
      (select xp::text from prism.member_levels where guild_id = ${guildId} and user_id = ${userId}) as xp,
      (select level from prism.member_levels where guild_id = ${guildId} and user_id = ${userId}) as level,
      (select balance::text from prism.wallets where guild_id = ${guildId} and user_id = ${userId}) as balance
  `.signal(timeout())
  return { bio: row?.bio ?? '', facets: row?.facets ?? [], xp: Number(row?.xp ?? 0), level: row?.level ?? 0, balance: Number(row?.balance ?? 0) }
}

export async function setBio(config: DashboardConfig, guildId: string, name: string, userId: string, bio: string) {
  const sql = database(config)
  await sql`
    with guild as (insert into prism.guilds (guild_id, name) values (${guildId}, ${guildName(name, guildId)}) on conflict (guild_id) do nothing)
    insert into prism_community.member_profiles (guild_id, user_id, bio) values (${guildId}, ${userId}, ${bio})
    on conflict (guild_id, user_id) do update set bio = excluded.bio, updated_at = now()
  `.signal(timeout())
}

// Returns true when the holding changed, so awarding twice or revoking twice reports no change.
export async function setFacet(config: DashboardConfig, guildId: string, name: string, actorId: string, userId: string, facetId: string, award: boolean) {
  const sql = database(config)
  const rows = award
    ? await sql`
      with guild as (insert into prism.guilds (guild_id, name) values (${guildId}, ${guildName(name, guildId)}) on conflict (guild_id) do nothing)
      insert into prism_community.member_facets (guild_id, user_id, facet_id, awarded_by) values (${guildId}, ${userId}, ${facetId}, ${actorId})
      on conflict do nothing returning facet_id
    `.signal(timeout())
    : await sql`
      delete from prism_community.member_facets where guild_id = ${guildId} and user_id = ${userId} and facet_id = ${facetId} returning facet_id
    `.signal(timeout())
  return rows.length > 0
}

export async function facetCounts(config: DashboardConfig, guildId: string) {
  const sql = database(config)
  const rows = await sql<{ facet_id: string; holders: number }[]>`
    select facet_id, count(*)::int as holders from prism_community.member_facets where guild_id = ${guildId} group by facet_id
  `.signal(timeout())
  return Object.fromEntries(rows.map(row => [row.facet_id, row.holders])) as Record<string, number>
}

// Removes holdings of facets that no longer exist after the settings were saved.
export async function pruneFacets(config: DashboardConfig, guildId: string, keep: string[]) {
  const sql = database(config)
  await sql`delete from prism_community.member_facets where guild_id = ${guildId} and not (facet_id = any(${keep}::text[]))`.signal(timeout())
}

// ---------- Chambers ----------

export type ChamberRow = { id: string; ownerId: string; channelId: string | null; locked: boolean; createdAt: string }
const chamberColumns = (sql: ISql) =>
  sql`id::text, owner_id as "ownerId", channel_id as "channelId", locked, to_char(created_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"') as "createdAt"`

// Reserves the member's chamber. created is false when the member already has one (or one is being made).
export async function reserveChamber(config: DashboardConfig, guildId: string, name: string, ownerId: string) {
  const sql = database(config)
  const [created] = await sql<ChamberRow[]>`
    with guild as (insert into prism.guilds (guild_id, name) values (${guildId}, ${guildName(name, guildId)}) on conflict (guild_id) do nothing)
    insert into prism_community.chambers (guild_id, owner_id) values (${guildId}, ${ownerId})
    on conflict (guild_id, owner_id) do nothing returning ${chamberColumns(sql)}
  `.signal(timeout())
  if (created) return { chamber: created, created: true }
  const [existing] = await sql<ChamberRow[]>`
    select ${chamberColumns(sql)} from prism_community.chambers where guild_id = ${guildId} and owner_id = ${ownerId}
  `.signal(timeout())
  return existing ? { chamber: existing, created: false } : null
}

export async function attachChamber(config: DashboardConfig, id: string, channelId: string) {
  const sql = database(config)
  await sql`update prism_community.chambers set channel_id = ${channelId} where id = ${id}::bigint`.signal(timeout())
}

export async function discardChamber(config: DashboardConfig, guildId: string, id: string, sql: ISql = database(config)) {
  await sql`delete from prism_community.chambers where guild_id = ${guildId} and id = ${id}::bigint`.signal(timeout())
}

export async function readChamber(config: DashboardConfig, guildId: string, by: { channelId: string } | { ownerId: string }) {
  const sql = database(config)
  const [row] = 'channelId' in by
    ? await sql<ChamberRow[]>`select ${chamberColumns(sql)} from prism_community.chambers where guild_id = ${guildId} and channel_id = ${by.channelId}`.signal(timeout())
    : await sql<ChamberRow[]>`select ${chamberColumns(sql)} from prism_community.chambers where guild_id = ${guildId} and owner_id = ${by.ownerId}`.signal(timeout())
  return row ?? null
}

export async function setChamberLocked(config: DashboardConfig, guildId: string, id: string, locked: boolean, sql: ISql = database(config)) {
  await sql`update prism_community.chambers set locked = ${locked} where guild_id = ${guildId} and id = ${id}::bigint`.signal(timeout())
}

/** Compares the expected owner and leaves the room alone if the target already owns one. */
export async function transferChamber(config: DashboardConfig, guildId: string, id: string, ownerId: string, expectedOwnerId: string, sql: ISql = database(config)) {
  const rows = await sql`
    update prism_community.chambers set owner_id = ${ownerId}
    where guild_id = ${guildId} and id = ${id}::bigint and owner_id = ${expectedOwnerId}
      and not exists (select 1 from prism_community.chambers where guild_id = ${guildId} and owner_id = ${ownerId})
    returning id
  `.signal(timeout())
  return rows.length === 1
}

// Keep the Discord mutation and its state change in one per-room critical section, including cleanup.
export function withChamberLock<T>(config: DashboardConfig, guildId: string, id: string, mutate: (room: ChamberRow, sql: ISql) => Promise<T>) {
  return database(config).begin(async sql => {
    await sql`set local lock_timeout = '1500ms'`.signal(timeout())
    const [room] = await sql<ChamberRow[]>`
      select ${chamberColumns(sql)} from prism_community.chambers
      where guild_id = ${guildId} and id = ${id}::bigint for update
    `.signal(timeout())
    return room ? await mutate(room, sql) : null
  })
}

export async function listChambers(config: DashboardConfig, guildId: string) {
  const sql = database(config)
  return sql<ChamberRow[]>`
    select ${chamberColumns(sql)} from prism_community.chambers where guild_id = ${guildId} order by created_at desc limit 50
  `.signal(timeout())
}

// ---------- Starboard ----------

// Records the star count. claimed is true only for the request that created the row, which then posts to the starboard.
export async function trackStars(config: DashboardConfig, guildId: string, name: string, messageId: string, channelId: string, stars: number) {
  const sql = database(config)
  const [row] = await sql<{ star_message_id: string | null; inserted: boolean }[]>`
    with guild as (insert into prism.guilds (guild_id, name) values (${guildId}, ${guildName(name, guildId)}) on conflict (guild_id) do nothing)
    insert into prism_community.starboard_posts as s (guild_id, message_id, channel_id, stars) values (${guildId}, ${messageId}, ${channelId}, ${stars})
    on conflict (guild_id, message_id) do update set stars = excluded.stars, updated_at = now()
    returning star_message_id, (xmax = 0) as inserted
  `.signal(timeout())
  return { starMessageId: row?.star_message_id ?? null, claimed: row?.inserted ?? false }
}

export async function setStarMessage(config: DashboardConfig, guildId: string, messageId: string, starMessageId: string | null) {
  const sql = database(config)
  if (starMessageId) await sql`update prism_community.starboard_posts set star_message_id = ${starMessageId} where guild_id = ${guildId} and message_id = ${messageId}`.signal(timeout())
  else await sql`delete from prism_community.starboard_posts where guild_id = ${guildId} and message_id = ${messageId} and star_message_id is null`.signal(timeout())
}

export async function starboardStats(config: DashboardConfig, guildId: string) {
  const sql = database(config)
  const [row] = await sql<{ posts: number; last: string | null }[]>`
    select count(*) filter (where star_message_id is not null)::int as posts, to_char(max(updated_at) at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"') as last
    from prism_community.starboard_posts where guild_id = ${guildId}
  `.signal(timeout())
  return { posts: row?.posts ?? 0, lastActivity: row?.last ?? null }
}

// ---------- Scheduled messages and reminders ----------

export type ScheduledRow = {
  id: string; kind: 'message' | 'reminder'; channelId: string; userId: string | null; content: string; repeatHours: number
  nextRunAt: string; status: 'scheduled' | 'sent' | 'cancelled' | 'failed'; createdBy: string; createdAt: string; lastMessageId: string | null
}
const scheduledColumns = (sql: ReturnType<typeof database>) => sql`
  id::text, kind, channel_id as "channelId", user_id as "userId", content, repeat_hours as "repeatHours", to_char(next_run_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"') as "nextRunAt",
  status, created_by as "createdBy", to_char(created_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"') as "createdAt", last_message_id as "lastMessageId"`

export type ScheduleInput = {
  requestKey: string; kind: 'message' | 'reminder'; channelId: string; userId: string | null; content: string; repeatHours: 0 | 24 | 168
  runAt: Date; createdBy: string
}

// Creates a scheduled message or reminder. A repeated request key returns 'duplicate'; the per-server
// (messages) or per-member (reminders) limit is checked under a lock so concurrent requests cannot exceed it.
export async function createScheduled(config: DashboardConfig, guildId: string, name: string, input: ScheduleInput, limit: number) {
  const sql = database(config)
  return sql.begin(async tx => {
    await tx`insert into prism.guilds (guild_id, name) values (${guildId}, ${guildName(name, guildId)}) on conflict (guild_id) do nothing`
    await tx`select pg_advisory_xact_lock(hashtext(${'prism-schedule:' + guildId + ':' + (input.kind === 'reminder' ? input.userId : 'guild')}))`
    const [existing] = await tx<{ id: string }[]>`select id::text from prism_community.scheduled_messages where guild_id = ${guildId} and request_key = ${input.requestKey}`
    if (existing) return { status: 'duplicate' as const, id: existing.id }
    const [counted] = await tx<{ active: number }[]>`
      select count(*)::int as active from prism_community.scheduled_messages
      where guild_id = ${guildId} and kind = ${input.kind} and status = 'scheduled'
        and (${input.kind} = 'message' or user_id = ${input.userId})
    `
    if ((counted?.active ?? 0) >= limit) return { status: 'limit' as const }
    const [row] = await tx<ScheduledRow[]>`
      insert into prism_community.scheduled_messages (guild_id, request_key, kind, channel_id, user_id, content, repeat_hours, next_run_at, created_by)
      values (${guildId}, ${input.requestKey}, ${input.kind}, ${input.channelId}, ${input.userId}, ${input.content}, ${input.repeatHours}, ${input.runAt}, ${input.createdBy})
      returning ${scheduledColumns(tx as never)}
    `
    return { status: 'created' as const, id: row!.id, row: row! }
  })
}

export async function listScheduled(config: DashboardConfig, guildId: string, kind: 'message' | 'reminder', userId: string | null = null) {
  const sql = database(config)
  const member = () => userId ? sql`and user_id = ${userId}` : sql``
  return sql<ScheduledRow[]>`
    select ${scheduledColumns(sql)} from prism_community.scheduled_messages
    where guild_id = ${guildId} and kind = ${kind} ${member()} and (status = 'scheduled' or created_at > now() - interval '30 days')
    order by (status = 'scheduled') desc, next_run_at limit 50
  `.signal(timeout())
}

// Members cancel only their own reminders; managers cancel any scheduled message in their server.
export async function cancelScheduled(config: DashboardConfig, guildId: string, id: string, ownerId: string | null = null) {
  const sql = database(config)
  const owner = () => ownerId ? sql`and user_id = ${ownerId}` : sql``
  const [row] = await sql<ScheduledRow[]>`
    update prism_community.scheduled_messages set status = 'cancelled'
    where guild_id = ${guildId} and id = ${id}::bigint and status = 'scheduled' ${owner()} returning ${scheduledColumns(sql)}
  `.signal(timeout())
  return row ?? null
}

export type DueScheduled = ScheduledRow & { guildId: string; dueAt: string; attempts: number }

// Leases due rows for two minutes so overlapping ticks never send the same row twice.
export async function claimDueScheduled(config: DashboardConfig, limit = 20) {
  const sql = database(config)
  return sql<DueScheduled[]>`
    with due as (
      select id, next_run_at as due_at from prism_community.scheduled_messages
      where status = 'scheduled' and next_run_at <= now() order by next_run_at limit ${limit} for update skip locked
    )
    update prism_community.scheduled_messages s set attempts = s.attempts + 1, next_run_at = now() + interval '2 minutes'
    from due where s.id = due.id
    returning s.id::text, s.kind, s.channel_id as "channelId", s.user_id as "userId", s.content, s.repeat_hours as "repeatHours",
      to_char(s.next_run_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"') as "nextRunAt", s.status, s.created_by as "createdBy", to_char(s.created_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"') as "createdAt",
      s.last_message_id as "lastMessageId", s.guild_id as "guildId", to_char(due.due_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"') as "dueAt", s.attempts
  `.signal(timeout(5_000))
}

export async function finishScheduled(config: DashboardConfig, row: DueScheduled, messageId: string | null) {
  const sql = database(config)
  if (messageId) {
    await sql`
      update prism_community.scheduled_messages set last_message_id = ${messageId}, attempts = 0,
        status = case when repeat_hours = 0 then 'sent' else 'scheduled' end,
        next_run_at = case when repeat_hours = 0 then next_run_at else ${row.dueAt}::timestamptz + make_interval(hours =>
          repeat_hours * (floor(extract(epoch from now() - ${row.dueAt}::timestamptz) / (repeat_hours * 3600))::int + 1)) end
      where id = ${row.id}::bigint
    `.signal(timeout())
  } else {
    await sql`
      update prism_community.scheduled_messages set status = case when attempts >= 3 then 'failed' else status end
      where id = ${row.id}::bigint
    `.signal(timeout())
  }
}

// ---------- Auto delete ----------

export async function autoDeleteGuilds(config: DashboardConfig, limit = 10) {
  const sql = database(config)
  const rows = await sql<{ guild_id: string; rules: unknown }[]>`
    select guild_id, settings_json->'autoDelete'->'rules' as rules from prism.guilds
    where jsonb_typeof(settings_json->'autoDelete'->'rules') = 'array' and jsonb_array_length(settings_json->'autoDelete'->'rules') > 0
    order by random() limit ${limit}
  `.signal(timeout())
  return rows.map(row => ({ guildId: row.guild_id, rules: row.rules as AutoDeleteRule[] }))
}

// ---------- Anti-nuke (prism.audit_logs) ----------

// Records one Discord audit log entry. Returns false when the entry was already recorded.
export async function recordNukeAction(config: DashboardConfig, guildId: string, name: string, entry: { key: string; actorId: string; action: string; targetId: string | null }) {
  const sql = database(config)
  const rows = await sql`
    with guild as (insert into prism.guilds (guild_id, name) values (${guildId}, ${guildName(name, guildId)}) on conflict (guild_id) do nothing)
    insert into prism.audit_logs (guild_id, actor_id, event_type, details)
    values (${guildId}, ${entry.actorId}, 'antinuke.action', ${sql.json({ key: entry.key, actorId: entry.actorId, action: entry.action, targetId: entry.targetId })}::jsonb)
    on conflict (guild_id, event_type, (details->>'key')) where event_type in ('antinuke.action', 'antinuke.triggered') do nothing
    returning id
  `.signal(timeout())
  return rows.length > 0
}

export async function countNukeActions(config: DashboardConfig, guildId: string, actorId: string, actions: string[], windowSeconds: number) {
  const sql = database(config)
  const [row] = await sql<{ total: number }[]>`
    select count(*)::int as total from prism.audit_logs
    where guild_id = ${guildId} and event_type = 'antinuke.action' and details->>'actorId' = ${actorId}
      and details->>'action' = any(${actions}::text[]) and created_at > now() - make_interval(secs => ${windowSeconds}::int)
  `.signal(timeout())
  return row?.total ?? 0
}

// One response per actor per window: returns false when another request already responded.
export async function claimNukeTrigger(config: DashboardConfig, guildId: string, key: string, details: Record<string, unknown>) {
  const sql = database(config)
  const rows = await sql`
    insert into prism.audit_logs (guild_id, actor_id, event_type, details)
    values (${guildId}, null, 'antinuke.triggered', ${sql.json({ ...details, key } as never)}::jsonb)
    on conflict (guild_id, event_type, (details->>'key')) where event_type in ('antinuke.action', 'antinuke.triggered') do nothing
    returning id
  `.signal(timeout())
  return rows.length > 0
}

export async function recentNukeTriggers(config: DashboardConfig, guildId: string) {
  const sql = database(config)
  return sql<{ createdAt: string; details: Record<string, unknown> }[]>`
    select to_char(created_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"') as "createdAt", details from prism.audit_logs
    where guild_id = ${guildId} and event_type = 'antinuke.triggered' order by created_at desc limit 10
  `.signal(timeout())
}

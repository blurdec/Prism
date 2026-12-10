import 'server-only'
import { randomInt } from 'node:crypto'
import { reserveChannelRename } from '@/lib/dashboard/channel-cooldown'
import { roleAbove } from '@/lib/dashboard/role-hierarchy'
import { permissionBits as p } from '@/lib/discord/permissions'
import { nonceFor, readBotContext } from '@/lib/safety/engine'
import { isSnowflake } from '@/types/discord'
import * as db from './database'
import { votedRecently } from '../growth/server'
import { voteBonus } from '../growth/sources'
import type { InteractionContext, Runtime } from './runtime'
import { isRecord, type CommunitySettings } from './settings'
import * as tdb from './tools-db'
import { blackjackButtons, blackjackDeck, blackjackText, parseBlackjackButton, playBlackjack, type BlackjackState } from './blackjack'
import { drawCard } from '@/components/cards/catalog'
import { changeOverwrites, chamberModalValue, chamberPanelPayload, matchesChamberOverwrites, selectedUser, type ChamberAction, type OverwriteChange } from './chamber-panel'
import {
  cardPrices, cardsCopy, drawText, findCard, inventoryText, isPack, notEnoughText, parseTradeButton, tradeCopy, tradeInsufficientText,
  tradeOfferMessage, tradeOutcomeText, tradeSentText,
} from '@/lib/cards/discord'
import {
  antiNukeAlert, auditActionTypes, bangkokDay, chamberBotPermissions, chamberName, coinflip, commandInput, countStars,
  dangerousPermissions, dice, expiredMessages, slots, slotSymbols, heldFacets, plainText, profileText, shardText, starboardPayload, validBet, windowKey, workAmount,
  type AuditEntryEvent,
} from './tools'

// Discord-facing work for Wave 3: /shards, /profile, /voice and /remind, voice and reaction events from the
// Member Worker (Chambers, Starboard), the once-a-minute tick (scheduled messages, reminders, auto delete),
// and Anti-nuke audit log entries.

async function body(response: Response | null): Promise<unknown> {
  if (!response?.ok) { await response?.body?.cancel().catch(() => {}); return null }
  return response.json().catch(() => null)
}

const send = (rt: Runtime, path: string, method: string, payload?: unknown, reason?: string) => rt.discord(path, {
  method,
  headers: { ...(payload === undefined ? {} : { 'Content-Type': 'application/json' }), ...(reason ? { 'X-Audit-Log-Reason': encodeURIComponent(reason) } : {}) },
  body: payload === undefined ? undefined : JSON.stringify(payload),
}).catch(() => null)

async function done(response: Response | null) {
  await response?.body?.cancel().catch(() => {})
  return response?.ok ?? false
}

export const deferredToolCommands = ['shards', 'profile', 'chamber', 'remind', 'cards']

// ---------- Commands ----------

export async function handleToolCommand(rt: Runtime, ctx: InteractionContext, name: string, payload: Record<string, unknown>, settings: CommunitySettings): Promise<string | null> {
  if (!deferredToolCommands.includes(name)) return null
  if (ctx.member.bot) return 'Bots cannot use this command.'
  const input = commandInput(payload.data)
  const interactionId = isSnowflake(payload.id) ? payload.id : null
  if (!interactionId) return 'Discord sent an incomplete command. Try again.'
  if (name === 'shards') return shardsCommand(rt, ctx, input, interactionId, settings, payload)
  if (name === 'profile') return profileCommand(rt, ctx, input, settings)
  if (name === 'chamber') return chamberCommand(rt, ctx, input, settings)
  if (name === 'cards') return input.sub === 'trade' ? cardTradeOffer(rt, ctx, input, interactionId, payload) : cardsCommandReply(rt, ctx, input, interactionId, settings)
  return remindCommand(rt, ctx, input, interactionId, settings)
}

type Input = ReturnType<typeof commandInput>

async function shardsCommand(rt: Runtime, ctx: InteractionContext, input: Input, interactionId: string, settings: CommunitySettings, payload: Record<string, unknown>) {
  const shards = settings.shards
  if (!shards.enabled) return 'Shards are turned off in this server.'
  const base = { userId: ctx.member.userId, actorId: ctx.member.userId, key: 'cmd:' + interactionId }
  const apply = (change: Omit<tdb.ShardChange, 'userId' | 'actorId' | 'key'> & { key?: string }) =>
    tdb.applyShards(rt.config, ctx.guildId, ctx.guildName, { ...base, ...change, key: change.key ?? base.key }).catch(() => null)
  const later = (iso: string) => `<t:${Math.floor(Date.parse(iso) / 1000)}:R>`
  switch (input.sub) {
    case 'balance': {
      const wallet = await tdb.readWallet(rt.config, ctx.guildId, ctx.member.userId).catch(() => null)
      if (!wallet) return 'Prism could not load your Shards right now.'
      return `You have **${shardText(wallet.balance)}**${wallet.rank ? ` · rank #${wallet.rank} in this server` : ''}.`
    }
    case 'daily': {
      const day = bangkokDay()
      const voted = process.env.TOPGG_WEBHOOK_SECRET ? await votedRecently(rt.config, ctx.member.userId).catch(() => false) : false
      const amount = voted ? voteBonus(shards.dailyAmount) : shards.dailyAmount
      const result = await apply({ type: 'daily', amount, key: `daily:${ctx.member.userId}:${day}`, guard: { kind: 'daily', day } })
      if (!result) return 'Prism could not reach the Shards database. Try again shortly.'
      if (result.status === 'ok') {
        const extra = voted ? ' (+50% for voting for Prism on top.gg)'
          : process.env.TOPGG_WEBHOOK_SECRET ? `\nVote for Prism on top.gg to get 50% more next time: <https://top.gg/bot/${rt.botId}/vote>` : ''
        return `You collected **${shardText(result.amount)}**${voted ? extra : ''}. Balance: ${shardText(result.balance)}.${voted ? '' : extra}`
      }
      if (result.status === 'cooldown') return `You already collected today’s Shards. Come back ${later(result.availableAt)}.`
      return `You already collected today’s Shards. Balance: ${shardText(result.balance)}.`
    }
    case 'work': {
      const amount = workAmount(shards, randomInt(0, 1_000_000) / 1_000_000)
      const result = await apply({ type: 'work', amount, guard: { kind: 'work', cooldownMinutes: shards.workCooldownMinutes } })
      if (!result) return 'Prism could not reach the Shards database. Try again shortly.'
      if (result.status === 'cooldown') return `You’re resting. You can work again ${later(result.availableAt)}.`
      if (result.status === 'insufficient') return 'Prism could not pay you right now.'
      return `You worked and earned **${shardText(result.amount)}**. Balance: ${shardText(result.balance)}.`
    }
    case 'pay': {
      const target = input.values.member
      const amount = input.values.amount
      if (!isSnowflake(target) || typeof amount !== 'number' || !Number.isInteger(amount) || amount < 1 || amount > 1_000_000) return 'Choose a member and an amount of at least 1 Shard.'
      if (target === ctx.member.userId) return 'You cannot pay yourself.'
      const resolved = isRecord(payload.data) && isRecord(payload.data.resolved) && isRecord(payload.data.resolved.users) ? payload.data.resolved.users[target] : null
      if (isRecord(resolved) && resolved.bot === true) return 'Bots cannot hold Shards.'
      const result = await tdb.transferShards(rt.config, ctx.guildId, ctx.guildName, { fromId: ctx.member.userId, toId: target, amount, key: 'pay:' + interactionId }).catch(() => null)
      if (!result) return 'Prism could not reach the Shards database. Try again shortly.'
      if (result.status === 'insufficient') return `You only have ${shardText(result.balance)}.`
      return `You gave **${shardText(amount)}** to <@${target}>. Balance: ${shardText(result.balance)}.`
    }
    case 'leaderboard': {
      const top = await tdb.readShardLeaders(rt.config, ctx.guildId).catch(() => null)
      if (!top) return 'Prism could not load the leaderboard right now.'
      if (!top.length) return 'Nobody has Shards yet. Start with /daily.'
      return `**Shards leaderboard**\n${top.map((row, index) => `${index + 1}. <@${row.userId}> · ${shardText(row.balance)}`).join('\n')}`
    }
    case 'history': {
      const page = await tdb.listTransactions(rt.config, ctx.guildId, 1, ctx.member.userId).catch(() => null)
      if (!page) return 'Prism could not load your history right now.'
      const rows = page.transactions.slice(0, 10)
      if (!rows.length) return 'You have no Shards history yet. Start with /daily.'
      return `**Your Shards history**\n${rows.map(row => {
        const amount = Number(row.amount)
        return `<t:${Math.floor(Date.parse(row.createdAt) / 1000)}:R> · ${row.type} · ${amount >= 0 ? '+' : '−'}${shardText(Math.abs(amount))}`
      }).join('\n')}`
    }
    case 'coinflip':
    case 'dice':
    case 'slots': {
      if (!shards.games) return 'Shards games are turned off in this server.'
      const bet = input.values.bet
      if (!validBet(bet, shards)) return `Bet between 10 and ${shardText(shards.maxBet)}.`
      let outcome
      if (input.sub === 'coinflip') {
        const side = input.values.side
        if (side !== 'heads' && side !== 'tails') return 'Choose heads or tails.'
        outcome = coinflip(bet, side, randomInt(0, 2) === 0 ? 0.25 : 0.75)
      } else if (input.sub === 'slots') {
        const reel = () => randomInt(0, slotSymbols.length)
        outcome = slots(bet, [reel(), reel(), reel()])
      } else {
        const guess = input.values.number
        if (typeof guess !== 'number' || !Number.isInteger(guess) || guess < 1 || guess > 6) return 'Guess a number from 1 to 6.'
        outcome = dice(bet, guess, randomInt(1, 7))
      }
      const result = await apply({ type: input.sub, amount: outcome.amount, guard: { kind: 'stake', stake: bet }, details: { bet, won: outcome.won } })
      if (!result) return 'Prism could not reach the Shards database. Try again shortly.'
      if (result.status === 'insufficient') return `You need at least ${shardText(bet)} to place that bet. Balance: ${shardText(result.balance)}.`
      if (result.status === 'cooldown') return 'Try again shortly.'
      const won = result.amount > 0
      if (result.amount === 0) return `${outcome.detail} Balance: ${shardText(result.balance)}.`
      return `${outcome.detail} ${won ? `You won **${shardText(result.amount)}**!` : `You lost ${shardText(-result.amount)}.`} Balance: ${shardText(result.balance)}.`
    }
  }
  return 'Choose a Shards command: /balance, /daily or /work.'
}

async function cardsCommandReply(rt: Runtime, ctx: InteractionContext, input: Input, interactionId: string, settings: CommunitySettings) {
  const locale = ctx.locale ?? 'th'
  if (!settings.shards.enabled) return cardsCopy.off[locale]
  if (input.sub === 'inventory') {
    const owned = await tdb.readCardInventory(rt.config, ctx.guildId, ctx.member.userId).catch(() => null)
    return owned ? inventoryText(locale, owned) : cardsCopy.load[locale]
  }
  if (input.sub !== 'draw') return cardsCopy.sub[locale]
  const pack = input.values.pack
  if (!isPack(pack)) return cardsCopy.pack[locale]
  const card = drawCard(pack, randomInt(0, 1_000_000) / 1_000_000)
  const result = await tdb.drawCardForShards(rt.config, ctx.guildId, ctx.guildName, {
    userId: ctx.member.userId, key: 'cmd:' + interactionId, pack, price: cardPrices[pack], card: { id: card.id, name: card.name, rarity: card.rarity },
  }).catch(() => null)
  if (!result) return cardsCopy.failed[locale]
  if (result.status === 'insufficient') return notEnoughText(locale, cardPrices[pack], result.balance)
  const drawn = findCard(result.cardId)
  return drawn ? drawText(locale, drawn, result.copies, result.balance) : cardsCopy.failed[locale]
}

// /cards trade: the offer is saved first, then posted in the channel with Accept and Decline buttons. If Discord
// refuses the post, the offer is cancelled so nothing waits on a message nobody can see.
async function cardTradeOffer(rt: Runtime, ctx: InteractionContext, input: Input, interactionId: string, payload: Record<string, unknown>) {
  const locale = ctx.locale ?? 'th'
  const targetId = input.values.member
  const data = isRecord(payload.data) ? payload.data : null
  const users = data && isRecord(data.resolved) && isRecord(data.resolved.users) ? data.resolved.users : {}
  const target = typeof targetId === 'string' && isRecord(users[targetId]) ? users[targetId] : null
  if (!isSnowflake(targetId) || targetId === ctx.member.userId || !target || target.bot === true) return tradeCopy.member[locale]
  const give = typeof input.values.give === 'string' ? findCard(input.values.give) : null
  const want = typeof input.values.want === 'string' ? findCard(input.values.want) : null
  if (!give || (input.values.want !== undefined && !want)) return tradeCopy.card[locale]
  const shards = input.values.shards ?? 0
  if (typeof shards !== 'number' || !Number.isInteger(shards) || shards < 0 || shards > 1_000_000) return tradeCopy.shards[locale]
  const row = (card: typeof give) => ({ id: card.id, name: card.name, rarity: card.rarity })
  const result = await tdb.createCardTrade(rt.config, ctx.guildId, ctx.guildName, {
    proposerId: ctx.member.userId, targetId, give: row(give), want: want ? row(want) : null, shards, key: 'cmd:' + interactionId,
  }).catch(() => null)
  if (!result) return tradeCopy.failed[locale]
  if (result.status === 'not_owned') return tradeCopy.notOwned[locale]
  if (result.status === 'too_many') return tradeCopy.tooMany[locale]
  const posted = await send(rt, `/channels/${ctx.channelId}/messages`, 'POST', {
    ...tradeOfferMessage(locale, result.trade), nonce: nonceFor(ctx.guildId, 'trade', String(result.trade.id)), enforce_nonce: true,
  })
  if (!(await done(posted))) {
    await tdb.decideCardTrade(rt.config, ctx.guildId, result.trade.id, ctx.member.userId, 'decline').catch(() => null)
    return tradeCopy.post[locale]
  }
  return tradeSentText(locale, targetId)
}

// Accept or Decline on an offer. Only the two members in the trade can press; only the target can accept.
// The decision is final, so the offer message loses its buttons and shows the outcome.
export async function handleTradeButton(rt: Runtime, ctx: InteractionContext, customId: string, settings: CommunitySettings | null) {
  const locale = ctx.locale ?? 'th'
  const button = parseTradeButton(customId)
  if (!button) return tradeCopy.missing[locale]
  if (button.action === 'accept' && settings && !settings.shards.enabled) return tradeCopy.off[locale]
  const result = await tdb.decideCardTrade(rt.config, ctx.guildId, button.tradeId, ctx.member.userId, button.action).catch(() => null)
  if (!result) return tradeCopy.failed[locale]
  if (result.status === 'missing' || result.status === 'forbidden' || result.status === 'closed') return tradeCopy[result.status][locale]
  if (result.status === 'insufficient') return tradeInsufficientText(locale, result.trade.shards, result.balance)
  if (result.status === 'unavailable' && result.side === 'want') return tradeCopy.wantGone[locale]
  const outcome = result.status === 'unavailable' ? 'cancelled' : result.status
  if (ctx.messageId) {
    const offer = tradeOfferMessage(locale, result.trade)
    await done(await send(rt, `/channels/${ctx.channelId}/messages/${ctx.messageId}`, 'PATCH', {
      content: offer.content + '\n' + tradeOutcomeText(locale, outcome, ctx.member.userId), allowed_mentions: { parse: [] }, components: [],
    }))
  }
  return result.status === 'unavailable' ? tradeCopy.giveGone[locale] : tradeOutcomeText(locale, outcome, ctx.member.userId)
}

async function profileCommand(rt: Runtime, ctx: InteractionContext, input: Input, settings: CommunitySettings) {
  if (!settings.profiles.enabled) return 'Profiles are turned off in this server.'
  if (input.sub === 'bio') {
    const bio = typeof input.values.text === 'string' ? plainText(input.values.text, 160) : ''
    return tdb.setBio(rt.config, ctx.guildId, ctx.guildName, ctx.member.userId, bio)
      .then(() => bio ? 'Your bio is saved.' : 'Your bio is cleared.', () => 'Prism could not save your bio right now.')
  }
  const target = typeof input.values.member === 'string' && isSnowflake(input.values.member) ? input.values.member : ctx.member.userId
  const profile = await tdb.readProfile(rt.config, ctx.guildId, target).catch(() => null)
  if (!profile) return 'Prism could not load that profile right now.'
  return profileText({ userId: target, ...profile, facets: heldFacets(settings.profiles.facets, profile.facets, profile.level),
    light: settings.levels.enabled, shards: settings.shards.enabled })
}

type ChamberMutation =
  | { kind: 'rename' | 'limit'; value: unknown }
  | { kind: 'transfer' | 'kick'; target: unknown }
  | { kind: 'claim' | 'lock' | 'unlock' | 'hide' | 'show' }

const chamberText = (locale: InteractionContext['locale']) => (th: string, en: string) => locale === 'th' ? th : en
const roomUnavailable = (t: ReturnType<typeof chamberText>) =>
  t('ไม่พบห้อง Chamber เข้าห้องเสียง Lobby เพื่อเปิดห้องของคุณ', 'No active Chamber found. Join the lobby voice channel to create one.')
const roomDatabaseError = (t: ReturnType<typeof chamberText>) =>
  t('Prism ติดต่อฐานข้อมูล Chambers ไม่ได้ ลองอีกครั้ง', 'Prism could not reach the Chambers database. Try again shortly.')
const voiceCheckFailed = (t: ReturnType<typeof chamberText>) =>
  t('Prism ตรวจสถานะห้องเสียงไม่ได้ ลองอีกครั้ง', 'Prism could not verify the Discord voice state. Try again shortly.')

async function chamberCommand(rt: Runtime, ctx: InteractionContext, input: Input, settings: CommunitySettings) {
  const t = chamberText(ctx.locale)
  if (!settings.chambers.enabled) return t('Chambers ถูกปิดอยู่ในเซิร์ฟเวอร์นี้', 'Chambers are turned off in this server.')
  if (input.sub === 'claim') {
    const channelId = await voiceChannelOf(rt, ctx.guildId, ctx.member.userId)
    if (channelId === undefined) return voiceCheckFailed(t)
    if (!channelId) return t('เข้าห้องเสียง Chamber ก่อนรับเป็นเจ้าของ', 'Join the Chamber voice channel before claiming it.')
    return mutateChamber(rt, ctx, { channelId }, { kind: 'claim' })
  }
  const owned = { ownerId: ctx.member.userId }
  switch (input.sub) {
    case 'name': return mutateChamber(rt, ctx, owned, { kind: 'rename', value: input.values.name })
    case 'limit': return mutateChamber(rt, ctx, owned, { kind: 'limit', value: input.values.members })
    case 'transfer': return mutateChamber(rt, ctx, owned, { kind: 'transfer', target: input.values.member })
    case 'lock': case 'unlock': case 'hide': case 'show':
      return mutateChamber(rt, ctx, owned, { kind: input.sub })
    default: return t('เลือกคำสั่งย่อยของ /voice', 'Choose a /voice subcommand.')
  }
}

// null means confirmed absent. An inaccessible guild, failed request, or malformed reply proves nothing.
async function voiceChannelOf(rt: Runtime, guildId: string, userId: string): Promise<string | null | undefined> {
  const response = await send(rt, `/guilds/${guildId}/voice-states/${userId}`, 'GET')
  if (response?.status === 404) {
    const error: unknown = await response.json().catch(() => null)
    return isRecord(error) && error.code === 10065 ? null : undefined
  }
  const state = await body(response)
  if (!isRecord(state)) return undefined
  if (state.channel_id === null) return null
  return isSnowflake(state.channel_id) ? state.channel_id : undefined
}

/** The buttons, menus and modals operate on the Chamber whose voice chat contains the panel. */
export async function chamberPanelAction(rt: Runtime, ctx: InteractionContext, action: ChamberAction, data: unknown, settings: CommunitySettings) {
  const t = chamberText(ctx.locale ?? 'th')
  if (!settings.chambers.enabled) return t('Chambers ถูกปิดอยู่ในเซิร์ฟเวอร์นี้', 'Chambers are turned off in this server.')
  const panel = { channelId: ctx.channelId }
  const actor = { ...ctx, locale: ctx.locale ?? 'th' } as const
  switch (action) {
    case 'rename-submit':
      return mutateChamber(rt, actor, panel, { kind: 'rename', value: chamberModalValue(data) })
    case 'limit-submit': {
      const limit = chamberModalValue(data)
      return mutateChamber(rt, actor, panel, { kind: 'limit', value: /^\d{1,2}$/.test(limit) ? Number(limit) : null })
    }
    case 'transfer': case 'kick':
      return mutateChamber(rt, actor, panel, { kind: action, target: selectedUser(data) })
    case 'claim': case 'lock': case 'unlock': case 'hide': case 'show':
      return mutateChamber(rt, actor, panel, { kind: action })
    default: return t('ปุ่มนี้ใช้ไม่ได้แล้ว', 'This action is no longer available.')
  }
}

class ChamberDiscordChangeError extends Error {}

async function mutateChamber(rt: Runtime, ctx: InteractionContext, by: { channelId: string } | { ownerId: string }, change: ChamberMutation) {
  const t = chamberText(ctx.locale)
  const { guildId, member: { userId } } = ctx
  const tryAgain = t('ห้องนี้กำลังถูกจัดการ ลองอีกครั้ง', 'Another Chamber change is in progress. Try again.')
  const discordRejected = t('Discord ไม่ยอมรับการเปลี่ยนนี้', 'Discord did not accept the change.')
  try {
    const existing = await tdb.readChamber(rt.config, guildId, by)
    if (!existing?.channelId) return roomUnavailable(t)
    return await tdb.withChamberLock(rt.config, guildId, existing.id, async (room, sql) => {
      if (!room.channelId) return roomUnavailable(t)
      const path = `/channels/${room.channelId}`
      let newOwner: string | null = null
      if (change.kind === 'claim') {
        if (room.ownerId === userId) return t('คุณเป็นเจ้าของห้องนี้อยู่แล้ว', 'You already own this Chamber.')
        const [actorVoice, ownerVoice] = await Promise.all([
          voiceChannelOf(rt, guildId, userId), voiceChannelOf(rt, guildId, room.ownerId),
        ])
        if (actorVoice === undefined || ownerVoice === undefined) return voiceCheckFailed(t)
        if (actorVoice !== room.channelId) return t('เข้าห้องเสียงนี้ก่อนรับเป็นเจ้าของ', 'Join this Chamber’s voice channel before claiming it.')
        if (ownerVoice === room.channelId) return t('เจ้าของยังอยู่ในห้องเสียง', 'The owner is still in this Chamber.')
        newOwner = userId
      } else if (room.ownerId !== userId) {
        return t('เฉพาะเจ้าของห้องที่ใช้คำสั่งนี้ได้', 'Only the Chamber owner can use this action.')
      }

      if (change.kind === 'rename') {
        const name = typeof change.value === 'string' ? plainText(change.value, 40).replace(/[\r\n]/g, ' ') : ''
        if (!name) return t('ใส่ชื่อห้อง', 'Choose a name.')
        const allowed = await reserveChannelRename(room.channelId, sql).catch(() => null)
        if (allowed === null) return t('Prism ตรวจระยะเวลาเปลี่ยนชื่อไม่ได้ ลองอีกครั้ง', 'Prism could not check the rename cooldown. Try again shortly.')
        if (!allowed) return t('เปลี่ยนชื่อห้องได้ 1 ครั้งทุก 10 นาที', 'You can rename your Chamber once every 10 minutes.')
        return await done(await send(rt, path, 'PATCH', { name }, 'Prism Chamber rename'))
          ? t(`เปลี่ยนชื่อห้องเป็น **${name}** แล้ว`, `Renamed your Chamber to **${name}**.`) : discordRejected
      }
      if (change.kind === 'limit') {
        const limit = change.value
        if (typeof limit !== 'number' || !Number.isInteger(limit) || limit < 0 || limit > 99) return t('ใส่ตัวเลข 0 ถึง 99', 'Choose a limit from 0 to 99.')
        if (!await done(await send(rt, path, 'PATCH', { user_limit: limit }, 'Prism Chamber limit'))) return discordRejected
        return limit ? t(`ห้องนี้รับได้ ${limit} คนแล้ว`, `Your Chamber now fits ${limit} members.`)
          : t('ห้องนี้ไม่จำกัดจำนวนคนแล้ว', 'Your Chamber has no member limit now.')
      }

      if (change.kind === 'transfer') {
        const target = change.target
        if (!isSnowflake(target) || target === userId || target === rt.botId) return t('เลือกสมาชิกคนอื่นในห้องนี้', 'Choose another member in this Chamber.')
        const [actorVoice, targetVoice] = await Promise.all([
          voiceChannelOf(rt, guildId, userId), voiceChannelOf(rt, guildId, target),
        ])
        if (actorVoice === undefined || targetVoice === undefined) return voiceCheckFailed(t)
        if (actorVoice !== room.channelId || targetVoice !== room.channelId) {
          return t('คุณและคนที่จะรับห้องต้องอยู่ในห้องเสียงนี้', 'You and the new owner must both be in this Chamber’s voice channel.')
        }
        newOwner = target
      }

      let overwrite: OverwriteChange
      if (newOwner) overwrite = { kind: 'owner', from: room.ownerId, to: newOwner }
      else if (change.kind === 'kick') {
        const target = change.target
        if (!isSnowflake(target) || target === userId || target === rt.botId) return t('เลือกคนที่จะเตะออก', 'Choose a member to remove.')
        overwrite = { kind: 'block', userId: target }
      } else if (change.kind === 'lock' || change.kind === 'unlock' || change.kind === 'hide' || change.kind === 'show') {
        overwrite = { kind: change.kind }
      } else return tryAgain

      const [context, channel] = await Promise.all([
        readBotContext(rt, guildId).catch(() => null), send(rt, path, 'GET').then(body),
      ])
      if (!context || (context.botBits & p.MANAGE_ROLES) === 0n) {
        return t('Prism ต้องมีสิทธิ์ Manage Roles เพื่อเปลี่ยนสิทธิ์ห้อง', 'Prism needs Manage Roles to change access to this Chamber.')
      }
      if (!isRecord(channel) || !Array.isArray(channel.permission_overwrites)) {
        return t('Prism อ่านสิทธิ์ห้องไม่ได้ ลองอีกครั้ง', 'Prism could not read the Chamber permissions. Try again shortly.')
      }
      if (newOwner && !await tdb.transferChamber(rt.config, guildId, room.id, newOwner, room.ownerId, sql)) {
        return t('คนที่จะรับห้องมี Chamber อยู่แล้ว', 'The new owner already has a Chamber.')
      }
      const permissions = changeOverwrites(channel.permission_overwrites, guildId, room.ownerId, rt.botId, overwrite)
      const patch = await send(rt, path, 'PATCH', { permission_overwrites: permissions }, `Prism Chamber ${change.kind}`)
      if (!await done(patch)) {
        // Discord may have applied a PATCH whose response did not arrive. Check before rolling back ownership.
        const uncertain = !patch || patch.status >= 500 || patch.status === 408
        const current = uncertain ? await body(await send(rt, path, 'GET')) : null
        if (!isRecord(current) || !matchesChamberOverwrites(current.permission_overwrites, permissions)) {
          throw new ChamberDiscordChangeError(discordRejected)
        }
      }
      if (newOwner) return t(`👑 <@${newOwner}> เป็นเจ้าของห้องนี้แล้ว`, `👑 <@${newOwner}> now owns this Chamber.`)
      if (overwrite.kind === 'block') {
        const target = overwrite.userId
        const inside = await voiceChannelOf(rt, guildId, target)
        if (inside === undefined || (inside === room.channelId
          && !await done(await send(rt, `/guilds/${guildId}/members/${target}`, 'PATCH', { channel_id: null }, 'Prism Chamber kick')))) {
          return t(`บล็อก <@${target}> แล้ว แต่ยืนยันการเตะออกไม่ได้`, `Blocked <@${target}> from rejoining. Could not confirm they were disconnected.`)
        }
        return t(`บล็อก <@${target}> ไม่ให้เข้าห้องนี้อีกแล้ว`, `Blocked <@${target}> from rejoining this Chamber.`)
      }
      if (change.kind === 'lock' || change.kind === 'unlock') {
        await tdb.setChamberLocked(rt.config, guildId, room.id, change.kind === 'lock', sql)
      }
      switch (change.kind) {
        case 'lock': return t('🔒 ล็อกห้องแล้ว', '🔒 Your Chamber is locked.')
        case 'unlock': return t('🔓 ปลดล็อกแล้ว', '🔓 Your Chamber is unlocked.')
        case 'hide': return t('🙈 ซ่อนห้องแล้ว', '🙈 Your Chamber is hidden from members without explicit access.')
        case 'show': return t('👁️ คืนการมองเห็นตามสิทธิ์ของห้องแล้ว', '👁️ Normal Chamber visibility restored.')
        default: return tryAgain
      }
    }) ?? roomUnavailable(t)
  } catch (error) {
    if (error instanceof ChamberDiscordChangeError) return error.message
    if (isRecord(error) && error.code === '55P03') return tryAgain
    if (isRecord(error) && error.code === '23505') return t('คนที่จะรับห้องมี Chamber อยู่แล้ว', 'The new owner already has a Chamber.')
    return roomDatabaseError(t)
  }
}

async function remindCommand(rt: Runtime, ctx: InteractionContext, input: Input, interactionId: string, settings: CommunitySettings) {
  if (!settings.reminders.enabled) return 'Reminders are turned off in this server.'
  if (input.sub === 'list') {
    const rows = await tdb.listScheduled(rt.config, ctx.guildId, 'reminder', ctx.member.userId).catch(() => null)
    if (!rows) return 'Prism could not load your reminders right now.'
    const active = rows.filter(row => row.status === 'scheduled')
    return active.length ? ['Your reminders:', ...active.map(row => `**#${row.id}** <t:${Math.floor(Date.parse(row.nextRunAt) / 1000)}:R> · ${row.content.slice(0, 80)}`)].join('\n')
      : 'You have no reminders.'
  }
  if (input.sub === 'cancel') {
    const id = input.values.id
    if (typeof id !== 'number' || !Number.isSafeInteger(id) || id < 1) return 'Use a reminder number from /remind list.'
    const row = await tdb.cancelScheduled(rt.config, ctx.guildId, String(id), ctx.member.userId).catch(() => undefined)
    if (row === undefined) return 'Prism could not cancel the reminder right now.'
    return row ? `Cancelled reminder #${id}.` : 'That reminder was not found, or it was already sent or cancelled.'
  }
  const minutes = input.values.minutes
  const text = typeof input.values.text === 'string' ? plainText(input.values.text, 300) : ''
  if (typeof minutes !== 'number' || !Number.isInteger(minutes) || minutes < 1 || minutes > 43_200) return 'Choose from 1 to 43,200 minutes (30 days).'
  if (!text) return 'Tell Prism what to remind you about.'
  const runAt = new Date(Date.now() + minutes * 60_000)
  const result = await tdb.createScheduled(rt.config, ctx.guildId, ctx.guildName, {
    requestKey: 'remind:' + interactionId, kind: 'reminder', channelId: ctx.channelId, userId: ctx.member.userId, content: text,
    repeatHours: 0, runAt, createdBy: ctx.member.userId,
  }, settings.reminders.maxPerMember).catch(() => null)
  if (!result) return 'Prism could not save the reminder right now.'
  if (result.status === 'limit') return `You can have up to ${settings.reminders.maxPerMember} reminders at a time. Cancel one with /remind cancel.`
  return `Reminder **#${result.id}** set for <t:${Math.floor(runAt.getTime() / 1000)}:f> in this channel.`
}

// ---------- Voice events: Chambers ----------

export type VoiceEvent = { kind: 'voice'; id: string; userId: string; name: string; joinedId: string | null; leftId: string | null; leftEmpty: boolean }

export function parseVoiceEvent(value: unknown): VoiceEvent | null {
  if (!isRecord(value) || value.kind !== 'voice' || typeof value.id !== 'string' || value.id.length > 96 || !isSnowflake(value.userId)
    || typeof value.name !== 'string' || (value.joinedId !== null && !isSnowflake(value.joinedId))
    || (value.leftId !== null && !isSnowflake(value.leftId)) || typeof value.leftEmpty !== 'boolean') return null
  return { kind: 'voice', id: value.id, userId: value.userId, name: value.name.slice(0, 100), joinedId: value.joinedId as string | null,
    leftId: value.leftId as string | null, leftEmpty: value.leftEmpty }
}

export async function handleVoiceEvent(rt: Runtime, guildId: string, guildName: string, event: VoiceEvent, settings: CommunitySettings) {
  const chambers = settings.chambers
  const result: { created?: string; moved?: boolean; removed?: string; problem?: string } = {}
  const left = event.leftId
  if (left && event.leftEmpty && left !== chambers.lobbyChannelId) {
    const chamber = await tdb.readChamber(rt.config, guildId, { channelId: left })
    if (chamber) await tdb.withChamberLock(rt.config, guildId, chamber.id, async (current, sql) => {
      if (current.channelId !== left || current.ownerId !== chamber.ownerId) return
      const members = await Promise.all([...new Set([current.ownerId, event.userId])].map(id => voiceChannelOf(rt, guildId, id)))
      if (members.some(voice => voice === undefined || voice === left)) return
      const response = await send(rt, `/channels/${left}`, 'DELETE', undefined, 'Prism Chamber is empty')
      if (await done(response) || response?.status === 404) {
        await tdb.discardChamber(rt.config, guildId, current.id, sql)
        result.removed = left
      }
    })
  }
  if (!chambers.enabled || !chambers.lobbyChannelId || !chambers.categoryId || event.joinedId !== chambers.lobbyChannelId) return result
  const move = async (channelId: string) => done(await send(rt, `/guilds/${guildId}/members/${event.userId}`, 'PATCH', { channel_id: channelId }, 'Prism Chamber'))
  let reserved = await tdb.reserveChamber(rt.config, guildId, guildName, event.userId)
  if (!reserved) return result
  if (!reserved.created) {
    const channelId = reserved.chamber.channelId
    if (!channelId) return result // Another request is creating it.
    const recreate = await tdb.withChamberLock(rt.config, guildId, reserved.chamber.id, async (room, sql) => {
      if (room.ownerId !== event.userId || room.channelId !== channelId) return false
      const existing = await send(rt, `/channels/${channelId}`, 'GET')
      if (await done(existing)) {
        result.moved = await move(channelId)
        return false
      }
      if (existing?.status !== 404) return false
      // The channel was deleted by hand: start over.
      await tdb.discardChamber(rt.config, guildId, room.id, sql)
      return true
    })
    if (!recreate) return result
    reserved = await tdb.reserveChamber(rt.config, guildId, guildName, event.userId)
    if (!reserved?.created) return result
  }
  const id = reserved.chamber.id
  const context = await readBotContext(rt, guildId).catch(() => null)
  if (!context || (context.botBits & chamberBotPermissions) !== chamberBotPermissions) {
    await tdb.discardChamber(rt.config, guildId, id)
    result.problem = 'Prism needs View Channels, Manage Channels, Move Members and Connect to create Chambers.'
    await db.audit(rt.config, guildId, guildName, null, 'chamber.failed', { targetId: event.userId, reason: result.problem }).catch(() => {})
    return result
  }
  const channel = await body(await send(rt, `/guilds/${guildId}/channels`, 'POST', {
    name: chamberName(chambers.nameTemplate, event.name), type: 2, parent_id: chambers.categoryId, user_limit: chambers.userLimit,
  }, 'Prism Chamber'))
  if (!isRecord(channel) || !isSnowflake(channel.id)) {
    await tdb.discardChamber(rt.config, guildId, id)
    result.problem = 'Discord did not let Prism create the Chamber. Check Prism’s permissions in the Chamber category.'
    await db.audit(rt.config, guildId, guildName, null, 'chamber.failed', { targetId: event.userId, reason: result.problem }).catch(() => {})
    return result
  }
  const channelId = channel.id
  await tdb.attachChamber(rt.config, id, channelId)
  result.created = channelId
  await tdb.withChamberLock(rt.config, guildId, id, async (room, sql) => {
    if (room.ownerId !== event.userId || room.channelId !== channelId) return
    result.moved = await move(channelId)
    if (!result.moved) {
      // The member left the lobby before the channel was ready.
      const deleted = await send(rt, `/channels/${channelId}`, 'DELETE', undefined, 'Prism Chamber owner left')
      if (await done(deleted) || deleted?.status === 404) {
        await tdb.discardChamber(rt.config, guildId, room.id, sql)
      }
    }
  })
  if (result.moved) await done(await send(rt, `/channels/${channelId}/messages`, 'POST', chamberPanelPayload(event.userId)))
  return result
}

// ---------- Reaction events: Starboard ----------

export type ReactionEvent = { kind: 'reaction'; id: string; channelId: string; messageId: string; parentId: string | null }

export function parseReactionEvent(value: unknown): ReactionEvent | null {
  if (!isRecord(value) || value.kind !== 'reaction' || typeof value.id !== 'string' || value.id.length > 96 || !isSnowflake(value.channelId)
    || !isSnowflake(value.messageId) || (value.parentId !== null && !isSnowflake(value.parentId))) return null
  return { kind: 'reaction', id: value.id, channelId: value.channelId, messageId: value.messageId, parentId: value.parentId as string | null }
}

export async function handleReactionEvent(rt: Runtime, guildId: string, guildName: string, event: ReactionEvent, settings: CommunitySettings) {
  const star = settings.starboard
  if (!star.enabled || !star.channelId || event.channelId === star.channelId) return null
  if (star.ignoredChannelIds.includes(event.channelId) || (event.parentId && star.ignoredChannelIds.includes(event.parentId))) return null
  const [source, board, message] = await Promise.all([
    body(await send(rt, `/channels/${event.parentId ?? event.channelId}`, 'GET')),
    body(await send(rt, `/channels/${star.channelId}`, 'GET')),
    body(await send(rt, `/channels/${event.channelId}/messages/${event.messageId}`, 'GET')),
  ])
  if (!isRecord(source) || !isRecord(board) || !isRecord(message) || source.guild_id !== guildId || board.guild_id !== guildId) return null
  // Never copy an age-restricted channel into a channel that is not age-restricted.
  if (source.nsfw === true && board.nsfw !== true) return null
  const authorId = isRecord(message.author) && isSnowflake(message.author.id) ? message.author.id : null
  if (isRecord(message.author) && message.author.bot === true) return null
  const users = await body(await send(rt, `/channels/${event.channelId}/messages/${event.messageId}/reactions/${encodeURIComponent(star.emoji)}?limit=100`, 'GET'))
  const stars = countStars(users, authorId)
  const tracked = await tdb.trackStars(rt.config, guildId, guildName, event.messageId, event.channelId, stars)
  const payload = starboardPayload({ guildId, channelId: event.channelId, messageId: event.messageId, emoji: star.emoji, stars, message })
  if (tracked.claimed) {
    if (stars < star.threshold) { await tdb.setStarMessage(rt.config, guildId, event.messageId, null); return { stars, posted: false } }
    const posted = await body(await send(rt, `/channels/${star.channelId}/messages`, 'POST', { ...payload, nonce: nonceFor(guildId, 'star', event.messageId), enforce_nonce: true }))
    await tdb.setStarMessage(rt.config, guildId, event.messageId, isRecord(posted) && isSnowflake(posted.id) ? posted.id : null)
    return { stars, posted: isRecord(posted) }
  }
  if (tracked.starMessageId) await done(await send(rt, `/channels/${star.channelId}/messages/${tracked.starMessageId}`, 'PATCH', { content: payload.content, allowed_mentions: { parse: [] } }))
  return { stars, posted: false }
}

// ---------- Tick: scheduled messages, reminders and auto delete ----------

export async function runScheduled(rt: Runtime) {
  const due = await tdb.claimDueScheduled(rt.config)
  let sent = 0
  for (const row of due) {
    const content = row.kind === 'reminder' ? `⏰ <@${row.userId}> Reminder: ${row.content}`.slice(0, 2000) : row.content
    const posted = await body(await send(rt, `/channels/${row.channelId}/messages`, 'POST', {
      content, allowed_mentions: row.kind === 'reminder' && row.userId ? { users: [row.userId] } : { parse: [] },
      nonce: nonceFor(row.guildId, 'scheduled', row.id, row.dueAt), enforce_nonce: true,
    }))
    const messageId = isRecord(posted) && isSnowflake(posted.id) ? posted.id : null
    await tdb.finishScheduled(rt.config, row, messageId).catch(() => {})
    if (messageId) sent++
    else if (row.attempts >= 3) await db.audit(rt.config, row.guildId, '', null, 'scheduled.failed', { scheduledId: row.id, channelId: row.channelId }).catch(() => {})
  }
  return sent
}

export async function runAutoDelete(rt: Runtime) {
  const guilds = await tdb.autoDeleteGuilds(rt.config)
  let deleted = 0
  for (const { guildId, rules } of guilds) {
    for (const rule of rules.slice(0, 10)) {
      if (!isRecord(rule) || !isSnowflake(rule.channelId) || typeof rule.afterMinutes !== 'number') continue
      const messages = await body(await send(rt, `/channels/${rule.channelId}/messages?limit=100`, 'GET'))
      const { bulk, single } = expiredMessages(messages, rule.afterMinutes, rule.keepPinned !== false)
      if (bulk.length >= 2) {
        if (await done(await send(rt, `/channels/${rule.channelId}/messages/bulk-delete`, 'POST', { messages: bulk }, 'Prism auto delete'))) deleted += bulk.length
      } else single.unshift(...bulk)
      for (const id of single) if (await done(await send(rt, `/channels/${rule.channelId}/messages/${id}`, 'DELETE', undefined, 'Prism auto delete'))) deleted++
    }
    void guildId
  }
  return deleted
}

// ---------- Anti-nuke ----------

export async function handleAuditEvent(rt: Runtime, guildId: string, guildName: string, event: AuditEntryEvent, settings: CommunitySettings) {
  const guard = settings.antiNuke
  const action = auditActionTypes[event.actionType]
  if (!guard.enabled || !action || !guard.actions.includes(action) || !guard.logChannelId) return null
  if (event.actorId === rt.botId || guard.trustedUserIds.includes(event.actorId)) return null
  if (!await tdb.recordNukeAction(rt.config, guildId, guildName, { key: event.id, actorId: event.actorId, action, targetId: event.targetId })) return null
  const count = await tdb.countNukeActions(rt.config, guildId, event.actorId, guard.actions, guard.windowSeconds)
  if (count < guard.threshold) return { count, triggered: false }
  if (!await tdb.claimNukeTrigger(rt.config, guildId, 'trigger:' + windowKey(event.actorId, guard.windowSeconds), { actorId: event.actorId, action, count, mode: guard.mode }))
    return { count, triggered: false }

  const stripped: string[] = []
  let note: string | null = null
  if (guard.mode === 'strip') {
    const [context, member] = await Promise.all([
      readBotContext(rt, guildId).catch(() => null),
      body(await send(rt, `/guilds/${guildId}/members/${event.actorId}`, 'GET')),
    ])
    const memberRoles = isRecord(member) && Array.isArray(member.roles) ? member.roles.filter(isSnowflake) : null
    if (!context || !memberRoles) note = 'Prism could not read the member or the server roles.'
    else if (context.ownerId === event.actorId) note = 'The server owner cannot be restricted.'
    else if (memberRoles.some(id => guard.trustedRoleIds.includes(id))) note = 'The member has a trusted role, so Prism only sent this alert.'
    else if ((context.botBits & p.MANAGE_ROLES) === 0n) note = 'Prism needs Manage Roles to remove roles.'
    else {
      const removable = context.roles.filter(role => memberRoles.includes(role.id) && !role.managed && role.id !== guildId
        && (role.permissions & dangerousPermissions) !== 0n && roleAbove(context.botTop, role))
      const blocked = context.roles.some(role => memberRoles.includes(role.id) && (role.permissions & dangerousPermissions) !== 0n
        && (role.managed || !roleAbove(context.botTop, role)))
      if (removable.length) {
        const keep = memberRoles.filter(id => !removable.some(role => role.id === id))
        if (await done(await send(rt, `/guilds/${guildId}/members/${event.actorId}`, 'PATCH', { roles: keep }, 'Prism Anti-nuke')))
          stripped.push(...removable.map(role => role.id))
        else note = 'Discord did not let Prism remove the roles.'
      }
      if (blocked) note = [note, 'Some dangerous roles are above Prism or managed by an integration, so Prism could not remove them.'].filter(Boolean).join(' ')
    }
  }
  await done(await send(rt, `/channels/${guard.logChannelId}/messages`, 'POST', {
    ...antiNukeAlert({ actorId: event.actorId, action, count, windowSeconds: guard.windowSeconds, stripped, note }),
    nonce: nonceFor(guildId, 'antinuke', windowKey(event.actorId, guard.windowSeconds)), enforce_nonce: true,
  }))
  await db.audit(rt.config, guildId, guildName, null, 'antinuke.response', { targetId: event.actorId, action, count, stripped: stripped.length, mode: guard.mode }).catch(() => {})
  return { count, triggered: true, stripped }
}

// ---------- /blackjack ----------
// The bet is taken when the round starts; Hit and Stand rebuild the round from the signed buttons (see blackjack.ts).

type BlackjackReply = { content: string; components: ReturnType<typeof blackjackButtons> }

async function finishBlackjack(rt: Runtime, ctx: InteractionContext, state: BlackjackState, stand: boolean, thai: boolean): Promise<BlackjackReply> {
  const view = playBlackjack(blackjackDeck(state.round, rt.config.sessionSecret), state, stand)
  if (!view.finished) return { content: blackjackText(view, state.bet, null, thai, shardText), components: blackjackButtons(ctx.guildId, ctx.member.userId, state, rt.config.sessionSecret, thai) }
  const settled = view.payout > 0
    ? await tdb.applyShards(rt.config, ctx.guildId, ctx.guildName, { userId: ctx.member.userId, actorId: ctx.member.userId, type: 'blackjack', amount: view.payout,
      key: `bj:${state.round}:end`, guard: { kind: 'adjust' }, details: { bet: state.bet, outcome: view.outcome } }).catch(() => null)
    : await tdb.readWallet(rt.config, ctx.guildId, ctx.member.userId).then(wallet => wallet && { balance: wallet.balance }).catch(() => null)
  if (!settled) return { content: thai ? 'Prism เชื่อมต่อฐานข้อมูล Shards ไม่สำเร็จ กดปุ่มอีกครั้ง' : 'Prism could not reach the Shards database. Press the button again.',
    components: blackjackButtons(ctx.guildId, ctx.member.userId, state, rt.config.sessionSecret, thai) }
  return { content: blackjackText(view, state.bet, settled.balance, thai, shardText), components: [] }
}

export async function startBlackjack(rt: Runtime, ctx: InteractionContext, payload: Record<string, unknown>, settings: CommunitySettings): Promise<{ content: string; components?: BlackjackReply['components'] }> {
  const thai = (ctx.locale ?? 'th') === 'th'
  const shards = settings.shards
  if (ctx.member.bot) return { content: 'Bots cannot use this command.' }
  if (!shards.enabled) return { content: 'Shards are turned off in this server.' }
  if (!shards.games) return { content: 'Shards games are turned off in this server.' }
  const round = isSnowflake(payload.id) ? payload.id : null
  if (!round) return { content: 'Discord sent an incomplete command. Try again.' }
  const bet = commandInput(payload.data).values.bet
  if (!validBet(bet, shards)) return { content: `Bet between 10 and ${shardText(shards.maxBet)}.` }
  const taken = await tdb.applyShards(rt.config, ctx.guildId, ctx.guildName, { userId: ctx.member.userId, actorId: ctx.member.userId, type: 'blackjack',
    amount: -bet, key: `bj:${round}`, guard: { kind: 'stake', stake: bet }, details: { bet } }).catch(() => null)
  if (!taken) return { content: 'Prism could not reach the Shards database. Try again shortly.' }
  if (taken.status === 'insufficient') return { content: `You need at least ${shardText(bet)} to place that bet. Balance: ${shardText(taken.balance)}.` }
  if (taken.status === 'cooldown') return { content: 'Try again shortly.' }
  return finishBlackjack(rt, ctx, { round, bet, taken: 2 }, false, thai)
}

export async function blackjackButton(rt: Runtime, ctx: InteractionContext, customId: string): Promise<BlackjackReply | string> {
  const thai = (ctx.locale ?? 'th') === 'th'
  const parsed = parseBlackjackButton(customId, ctx.guildId, ctx.member.userId, rt.config.sessionSecret)
  if (!parsed) return thai ? 'ปุ่มนี้เป็นของรอบที่คนอื่นเล่นอยู่ เริ่มรอบของคุณด้วย /blackjack' : 'This round belongs to someone else. Start your own with /blackjack.'
  const state = parsed.action === 'hit' ? { ...parsed.state, taken: parsed.state.taken + 1 } : parsed.state
  return finishBlackjack(rt, ctx, state, parsed.action === 'stand', thai)
}

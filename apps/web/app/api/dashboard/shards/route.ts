import type { NextRequest } from 'next/server'
import { createSettingsRateLimiter } from '@/lib/dashboard/settings-request'
import { discordFetch } from '@/lib/notifications/discord'
import { isRecord } from '@/lib/notifications/template'
import { authorize, fail, json } from '@/lib/safety/request'
import * as db from '@/lib/community/database'
import * as tdb from '@/lib/community/tools-db'
import { pageNumber } from '@/lib/community/request'
import { parseCommunityChange } from '@/lib/community/settings'
import { parseAdjustment } from '@/lib/community/tool-requests'
import { saveToolModule, settingsOrDefault } from '@/lib/community/tool-routes'
import { isSnowflake } from '@/types/discord'
import { discordFailureResponse } from '@/lib/dashboard/discord'

export const runtime = 'nodejs'
export const maxDuration = 30
const reads = createSettingsRateLimiter(30, 60_000, 1024)
const writes = createSettingsRateLimiter(10, 60_000, 1024)

export async function GET(request: NextRequest) {
  const auth = await authorize(request, false, reads, 4096, undefined, 'shards')
  if (auth instanceof Response) return auth
  const page = pageNumber(request.nextUrl.searchParams.get('page'))
  const member = request.nextUrl.searchParams.get('userId')
  if (!page || (member !== null && !isSnowflake(member))) return fail(400, 'Invalid page or member.')
  const { config, guildId } = auth
  try {
    const [settings, board, history] = await Promise.all([
      db.readCommunitySettings(config, guildId), tdb.readShardBoard(config, guildId), tdb.listTransactions(config, guildId, page, member),
    ])
    return json({ settings: settingsOrDefault(settings).shards, board, history, databaseAvailable: true, access: auth.access })
  } catch (error) {
    return discordFailureResponse(error) ?? fail(502, 'Could not reach the Shards database. Try again.')
  }
}

export async function PATCH(request: NextRequest) {
  const auth = await authorize(request, true, writes, 4096,
    changes => parseCommunityChange(changes, 'shards') ? null : 'Check the highlighted Shards settings and their limits.', 'shards')
  if (auth instanceof Response) return auth
  const change = parseCommunityChange(auth.changes, 'shards')
  if (!change || change.module !== 'shards') return fail(400, 'Check the highlighted Shards settings and their limits.')
  try {
    const notice = await saveToolModule(auth, change, true)
    return json({ settings: change.settings, notice })
  } catch {
    return fail(502, 'Could not reach Discord or the settings database. Try again.')
  }
}

// Grants or removes Shards from one member, with a reason. The request id makes a retried click safe.
export async function POST(request: NextRequest) {
  const auth = await authorize(request, true, writes, 1024,
    changes => parseAdjustment(changes) ? null : 'Enter a member ID, a whole number of Shards and a reason.', 'shards')
  if (auth instanceof Response) return auth
  const adjust = parseAdjustment(auth.changes)
  if (!adjust) return fail(400, 'Enter a member ID, a whole number of Shards and a reason.')
  const { config, bot, guildId, guildName, viewer } = auth
  try {
    const member = await discordFetch(bot, `/guilds/${guildId}/members/${adjust.userId}`)
    const found: unknown = member.ok ? await member.json() : (await member.body?.cancel(), null)
    if (!isRecord(found) || (isRecord(found.user) && found.user.bot === true)) return fail(404, 'That member is not in this server, or is a bot.')
    const result = await tdb.applyShards(config, guildId, guildName, {
      userId: adjust.userId, type: 'adjust', amount: adjust.amount, key: 'adjust:' + adjust.requestId, actorId: viewer.id,
      details: { reason: adjust.reason }, guard: { kind: 'adjust' },
    })
    if (result.status === 'insufficient') return fail(409, `That would leave the member below zero. Their balance is ${result.balance}.`)
    if (result.status === 'cooldown') return fail(409, 'Try again.')
    if (result.status === 'ok') await db.audit(config, guildId, guildName, viewer.id, 'shards.adjusted', { targetId: adjust.userId, amount: adjust.amount, reason: adjust.reason }).catch(() => {})
    return json({ balance: result.balance, duplicate: result.status === 'duplicate' })
  } catch {
    return fail(502, 'Could not reach Discord or the Shards database. Try again.')
  }
}

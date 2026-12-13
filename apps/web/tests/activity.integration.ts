import assert from 'node:assert/strict'
import { test } from 'node:test'
import postgres from 'postgres'
import { emptyTotals, weekStart } from '../lib/community/activity'
import { bumpActivity, readFocusStats, readGoalProgress, readMemberStats, readSpectrumTotals } from '../lib/community/activity-server'
import { createGoal, endGoal, goalViews, listGoals } from '../lib/community/goals-server'
import type { DashboardConfig } from '../lib/dashboard/config'

const testDatabase = process.env.PRISM_TEST_DATABASE_URL
const guildId = '1970000000000000001'
const [ari, mint] = ['1970000000000000002', '1970000000000000003']
const channel = '1970000000000000004'
const config = { databaseUrl: testDatabase } as unknown as DashboardConfig

test('activity counters add up per member and feed spectrum, goals and focus stats', { skip: !testDatabase }, async () => {
  const sql = postgres(testDatabase!, { max: 1 })
  try {
    await sql`delete from prism_community.server_goals where guild_id = ${guildId}`
    await sql`delete from prism_community.activity_daily where guild_id = ${guildId}`
    await sql`insert into prism.guilds (guild_id, name) values (${guildId}, 'Activity test') on conflict (guild_id) do nothing`

    await bumpActivity(config, guildId, 'message', [ari, mint])
    await bumpActivity(config, guildId, 'message', [ari])
    await bumpActivity(config, guildId, 'voice', [ari], 30)
    await bumpActivity(config, guildId, 'focus', [ari, mint], 25)
    // Unknown members are counted; an empty list does nothing.
    await bumpActivity(config, guildId, 'music', [], 3)

    const totals = await readSpectrumTotals(config, guildId, ari)
    assert.deepEqual(totals, { ...emptyTotals(), chat: 2, voice: 30, focus: 25 })

    const start = weekStart(new Date())
    const end = new Date(start.getTime() + 7 * 86_400_000)
    const progress = await readGoalProgress(config, guildId, 'message', start, end)
    assert.deepEqual(progress.sort((a, b) => a.userId.localeCompare(b.userId)), [{ userId: ari, amount: 2 }, { userId: mint, amount: 1 }])

    const id = await createGoal(config, guildId, 'Activity test', { title: 'Chat week', metric: 'message', target: 10, channelId: channel, rewardShards: 5, rewardRoleId: null, repeatWeekly: true, days: 7 })
    assert.ok(id)
    const [view] = await goalViews(config, guildId)
    assert.equal(view?.progress, 3)
    assert.equal(view?.contributors, 2)
    assert.equal(view?.completed, false)

    // Three goals at most at a time.
    for (const title of ['Two', 'Three']) await createGoal(config, guildId, 'Activity test', { title, metric: 'voice', target: 60, channelId: channel, rewardShards: 0, rewardRoleId: null, repeatWeekly: false, days: 3 })
    assert.equal(await createGoal(config, guildId, 'Activity test', { title: 'Four', metric: 'voice', target: 60, channelId: channel, rewardShards: 0, rewardRoleId: null, repeatWeekly: false, days: 3 }), null)
    await endGoal(config, guildId, id!)
    assert.equal((await listGoals(config, guildId)).length, 2)

    const stats = await readMemberStats(config, guildId, ari)
    assert.deepEqual(stats.messages, [2, 2, 2])
    assert.deepEqual(stats.voiceMinutes, [30, 30, 30])
    assert.equal(stats.messageRank, 1)
    assert.equal(stats.voiceRank, 1)
    assert.equal((await readMemberStats(config, guildId, mint)).messageRank, 2)

    const focus = await readFocusStats(config, guildId, ari)
    assert.equal(focus.today, 25)
    assert.equal(focus.week, 25)
    assert.equal(focus.total, 25)
    assert.equal(focus.top.length, 2)
  } finally {
    await sql`delete from prism_community.server_goals where guild_id = ${guildId}`
    await sql`delete from prism_community.activity_daily where guild_id = ${guildId}`
    await sql.end()
  }
})

test('Activity pages preserve actor and group in both directions even with tied timestamps', { skip: !testDatabase }, async () => {
  const { readActivityPage } = await import('../lib/dashboard/activity-log')
  const { memberRead } = await import('../lib/dashboard/database')
  const sql = postgres(testDatabase!, { max: 1 })
  const guild = '1970000000000000987'
  try {
    await sql`insert into prism.guilds (guild_id, name) values (${guild}, 'Activity paging') on conflict do nothing`
    await sql`delete from prism.audit_logs where guild_id = ${guild}`
    await sql`insert into prism.audit_logs (guild_id, actor_id, event_type, details)
      select ${guild}, case when n = 53 then ${mint} else ${ari} end, case when n = 54 then 'ticket.open' else 'notification.test_sent' end, '{}'::jsonb from generate_series(1,54) n`
    let calls = 0
    const filter = { group: 'alerts', actorId: ari, days: 7, before: null } as const
    const first = await memberRead(config, async () => {
      if (++calls === 1) throw Object.assign(new Error('wake'), { code: 'CONNECTION_CLOSED' })
      return readActivityPage(config, guild, filter)
    })
    assert.equal(calls, 2)
    const middle = await readActivityPage(config, guild, { ...filter, before: first.next })
    const last = await readActivityPage(config, guild, { ...filter, before: middle.next })
    assert.equal(last.next, null)
    assert.equal(new Set([...first.entries, ...middle.entries, ...last.entries].map(row => row.id)).size, 52)
    assert.deepEqual(await readActivityPage(config, guild, { ...filter, after: last.previous! }), middle)
    assert.deepEqual(await readActivityPage(config, guild, { ...filter, after: middle.previous! }), first)
  } finally {
    await sql`delete from prism.audit_logs where guild_id = ${guild}`
    await sql`delete from prism.guilds where guild_id = ${guild}`
    await sql.end()
  }
})

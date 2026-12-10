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

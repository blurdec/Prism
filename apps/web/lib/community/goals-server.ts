import 'server-only'
import type { DashboardConfig } from '@/lib/dashboard/config'
import { database } from '@/lib/dashboard/database'
import { isSnowflake } from '@/types/discord'
import { goalEmbed, goalPeriod, parseGoalInput, type GoalInput, type GoalMetric, type GoalView } from './activity'
export { goalPeriod, parseGoalInput, type GoalInput }
import { readGoalProgress } from './activity-server'
import { changeRoles, type Runtime } from './runtime'
import { applyShards } from './tools-db'
import { isRecord } from './settings'

const timeout = () => AbortSignal.timeout(5000)
export const goalLimit = 3
const rolesPerRun = 8

export type GoalRow = {
  id: string; title: string; metric: GoalMetric; target: number; channelId: string; messageId: string | null
  rewardShards: number; rewardRoleId: string | null; repeatWeekly: boolean; periodStart: string; periodEnd: string
  progress: number; completedAt: string | null; lastError: string | null
}

const columns = (sql: ReturnType<typeof database>) => sql`
  id::text, title, metric, target, channel_id as "channelId", message_id as "messageId", reward_shards as "rewardShards",
  reward_role_id as "rewardRoleId", repeat_weekly as "repeatWeekly", period_start::text as "periodStart", period_end::text as "periodEnd",
  progress, completed_at::text as "completedAt", last_error as "lastError"`

export async function listGoals(config: DashboardConfig, guildId: string) {
  const sql = database(config)
  return sql<GoalRow[]>`select ${columns(sql)} from prism_community.server_goals where guild_id = ${guildId} and ended_at is null order by id`.signal(timeout())
}

export async function createGoal(config: DashboardConfig, guildId: string, guildName: string, input: GoalInput, limit = goalLimit) {
  const sql = database(config)
  const { start, end } = goalPeriod(input)
  return sql.begin(async tx => {
    await tx`insert into prism.guilds (guild_id, name) values (${guildId}, ${guildName.slice(0, 100) || guildId}) on conflict (guild_id) do nothing`
    await tx`select pg_advisory_xact_lock(hashtextextended('prism:goals:' || ${guildId}, 0))`
    const [count] = await tx<{ n: number }[]>`select count(*)::int as n from prism_community.server_goals where guild_id = ${guildId} and ended_at is null`
    if ((count?.n ?? 0) >= limit) return null
    const [row] = await tx<{ id: string }[]>`
      insert into prism_community.server_goals (guild_id, title, metric, target, channel_id, reward_shards, reward_role_id, repeat_weekly, period_start, period_end)
      values (${guildId}, ${input.title}, ${input.metric}, ${input.target}, ${input.channelId}, ${input.rewardShards}, ${input.rewardRoleId},
        ${input.repeatWeekly}, ${start}, ${end})
      returning id::text
    `
    return row?.id ?? null
  })
}

export async function endGoal(config: DashboardConfig, guildId: string, id: string) {
  const rows = await database(config)`
    update prism_community.server_goals set ended_at = now() where guild_id = ${guildId} and id = ${id}::bigint and ended_at is null returning id
  `.signal(timeout())
  return rows.length > 0
}

/** /goal: every running goal with its live total. */
export async function goalViews(config: DashboardConfig, guildId: string): Promise<GoalView[]> {
  const goals = await listGoals(config, guildId)
  return Promise.all(goals.map(async goal => {
    const helpers = await readGoalProgress(config, guildId, goal.metric, new Date(goal.periodStart), new Date(goal.periodEnd))
    return view(goal, helpers)
  }))
}

function view(goal: GoalRow, helpers: { userId: string; amount: number }[]): GoalView {
  const progress = helpers.reduce((sum, helper) => sum + helper.amount, 0)
  return {
    title: goal.title, metric: goal.metric, target: goal.target, progress, periodEnd: new Date(goal.periodEnd),
    completed: !!goal.completedAt || progress >= goal.target, rewardShards: goal.rewardShards, rewardRoleId: goal.rewardRoleId, contributors: helpers.length,
  }
}

async function readJson(response: Response) {
  if (response.ok) return response.json() as Promise<unknown>
  await response.body?.cancel().catch(() => {})
  return null
}

/**
 * Scheduler job (every few minutes): refreshes each goal's message, rewards everyone who helped once the target
 * is reached, and starts the next week for repeating goals. Each goal is leased, so overlapping runs never
 * repeat a payout; Shards payouts also use one idempotency key per goal, period and member.
 */
export async function runGoals(rt: Runtime) {
  const sql = database(rt.config)
  const due = await sql<(GoalRow & { guildId: string; lease: string; rewardedUsers: string[]; rewardedAt: string | null })[]>`
    with due as (
      select id from prism_community.server_goals
      where ended_at is null and next_check <= now() and (lease_until is null or lease_until <= now())
      order by next_check limit 5 for update skip locked
    )
    update prism_community.server_goals g set lease_until = now() + interval '50 seconds' from due where g.id = due.id
    returning ${columns(sql)}, g.guild_id as "guildId", g.lease_until::text as lease, g.rewarded_users as "rewardedUsers", g.rewarded_at::text as "rewardedAt"
  `.signal(timeout())

  const results = await Promise.allSettled(due.map(async goal => {
    let error: string | null = null
    let messageId = goal.messageId
    let completedAt = goal.completedAt
    let rewardedAt = goal.rewardedAt
    let rewarded = Array.isArray(goal.rewardedUsers) ? goal.rewardedUsers.filter(isSnowflake) : []
    const start = new Date(goal.periodStart)
    const end = new Date(goal.periodEnd)
    const helpers = await readGoalProgress(rt.config, goal.guildId, goal.metric, start, end)
    const current = view(goal, helpers)
    if (current.completed && !completedAt) completedAt = new Date().toISOString()

    // Post the goal message once, then edit it in place.
    const body = { embeds: [goalEmbed({ ...current, completed: !!completedAt })], allowed_mentions: { parse: [] } }
    const path = `/channels/${goal.channelId}/messages`
    const edited = messageId ? await rt.discord(`${path}/${messageId}`, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }) : null
    if (edited?.ok) await edited.body?.cancel().catch(() => {})
    else {
      if (edited) await edited.body?.cancel().catch(() => {})
      const posted = await readJson(await rt.discord(path, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }))
      if (isRecord(posted) && isSnowflake(posted.id)) messageId = posted.id
      else error = 'Prism could not post the goal message. Check View Channel, Send Messages and Embed Links in that channel.'
    }

    // Rewards: Shards for everyone at once (idempotent), the role a few members per run.
    if (completedAt && !rewardedAt) {
      if (goal.rewardShards > 0) {
        await Promise.all(helpers.map(helper => applyShards(rt.config, goal.guildId, goal.guildId, {
          userId: helper.userId, type: 'goal_reward', amount: goal.rewardShards, key: `goal:${goal.id}:${goal.periodStart}:${helper.userId}`,
          actorId: null, details: { goalId: goal.id }, guard: { kind: 'adjust' },
        }).catch(() => { error = 'Some Shards rewards could not be paid; Prism will retry.' })))
      }
      const waiting = goal.rewardRoleId ? helpers.map(helper => helper.userId).filter(id => !rewarded.includes(id)) : []
      for (const userId of waiting.slice(0, rolesPerRun)) {
        const problem = await changeRoles(rt, goal.guildId, userId, [goal.rewardRoleId!], [], `Prism server goal: ${goal.title}`).catch(() => 'failed')
        if (problem) error = problem.slice(0, 300)
        rewarded = [...rewarded, userId]
      }
      if (!error && waiting.length <= rolesPerRun) rewardedAt = new Date().toISOString()
    }

    // The period is over: a repeating goal starts next week with a fresh message, a one-off goal ends.
    const over = Date.now() >= end.getTime() && (!completedAt || rewardedAt)
    const next = over && goal.repeatWeekly ? { start: end, end: new Date(end.getTime() + 7 * 86_400_000) } : null
    await sql`
      update prism_community.server_goals set
        progress = ${current.progress}, message_id = ${next ? null : messageId}, last_error = ${error},
        completed_at = ${next ? null : completedAt}, rewarded_at = ${next ? null : rewardedAt},
        rewarded_users = ${sql.json(next ? [] : rewarded)}::jsonb,
        period_start = ${next ? next.start : start}, period_end = ${next ? next.end : end},
        ended_at = case when ${over && !next} then now() else null end,
        next_check = now() + interval '5 minutes', lease_until = null
      where id = ${goal.id}::bigint and lease_until = ${goal.lease}::timestamptz
    `.signal(timeout())
    return !error
  }))
  return results.filter(result => result.status === 'fulfilled' && result.value).length
}

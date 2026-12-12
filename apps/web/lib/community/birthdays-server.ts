import 'server-only'
import type { DashboardConfig } from '@/lib/dashboard/config'
import { database } from '@/lib/dashboard/database'
import { highestRole, roleAbove } from '@/lib/dashboard/role-hierarchy'
import { permissionBits as p } from '@/lib/discord/permissions'
import { readBotContext } from '@/lib/safety/engine'
import { bangkokToday, birthdayMessage, daysUntil, formatDuration, parseBirthdayCommand, parseTimedRoleCommand, thaiMonths, thaiTimedRoleProblem } from './birthdays'
import * as communityDb from './database'
import { changeRoles, type InteractionContext, type Runtime } from './runtime'
import type { CommunitySettings } from './settings'
import { premiumLimits } from '@/lib/premium/server'

const timeout = () => AbortSignal.timeout(5000)
const ensureGuild = (sql: ReturnType<typeof database>, guildId: string, name: string) =>
  sql`insert into prism.guilds (guild_id, name) values (${guildId}, ${name.slice(0, 100) || guildId}) on conflict (guild_id) do nothing`

// ---------- Birthdays ----------

export async function saveBirthday(config: DashboardConfig, guildId: string, guildName: string, userId: string, day: number, month: number) {
  const sql = database(config)
  await ensureGuild(sql, guildId, guildName)
  await sql`
    insert into prism_community.birthdays (guild_id, user_id, month, day) values (${guildId}, ${userId}, ${month}, ${day})
    on conflict (guild_id, user_id) do update set month = excluded.month, day = excluded.day, updated_at = now()
  `.signal(timeout())
}

export async function removeBirthday(config: DashboardConfig, guildId: string, userId: string) {
  const rows = await database(config)`delete from prism_community.birthdays where guild_id = ${guildId} and user_id = ${userId} returning user_id`.signal(timeout())
  return rows.length > 0
}

export type UpcomingBirthday = { userId: string; month: number; day: number; inDays: number }

/** The next birthdays from today (Bangkok), soonest first, and how many members saved one. */
export async function upcomingBirthdays(config: DashboardConfig, guildId: string, limit = 10, now = new Date()) {
  const rows = await database(config)<{ userId: string; month: number; day: number }[]>`
    select user_id as "userId", month, day from prism_community.birthdays where guild_id = ${guildId}
  `.signal(timeout())
  const today = bangkokToday(now)
  const sorted = rows.map(row => ({ ...row, inDays: daysUntil(row, today) })).sort((a, b) => a.inDays - b.inDays || a.userId.localeCompare(b.userId))
  return { total: rows.length, upcoming: sorted.slice(0, limit) }
}

/**
 * Scheduler job: after midnight Bangkok time, greets everyone whose birthday is today (once a year per member, the
 * claim is the birthday_runs row) and gives the optional role; removes that role 24 hours later.
 */
export async function runBirthdays(rt: Runtime, now = new Date()) {
  const sql = database(rt.config)
  const today = bangkokToday(now)
  const claimed = await sql<{ guildId: string; userId: string }[]>`
    insert into prism_community.birthday_runs (guild_id, user_id, year)
    select b.guild_id, b.user_id, ${today.year} from prism_community.birthdays b
    join prism.guilds g on g.guild_id = b.guild_id
    where g.settings_json -> 'birthdays' ->> 'enabled' = 'true'
      and ((b.month = ${today.month} and b.day = ${today.day}) or (${today.includeLeapDay} and b.month = 2 and b.day = 29))
      and not exists (select 1 from prism_community.birthday_runs r where r.guild_id = b.guild_id and r.user_id = b.user_id and r.year = ${today.year})
    limit 50
    on conflict do nothing
    returning guild_id as "guildId", user_id as "userId"
  `.signal(timeout())
  const byGuild = new Map<string, string[]>()
  for (const row of claimed) byGuild.set(row.guildId, [...byGuild.get(row.guildId) ?? [], row.userId])
  let greeted = 0
  for (const [guildId, userIds] of byGuild) {
    const settings = (await communityDb.readCommunitySettings(rt.config, guildId).catch(() => null))?.birthdays
    if (!settings?.enabled || !settings.channelId) continue
    let roleId: string | null = null
    if (settings.roleId) {
      for (const userId of userIds) {
        const problem = await changeRoles(rt, guildId, userId, [settings.roleId], [], 'Prism birthday role').catch(() => 'failed')
        if (problem) continue
        roleId = settings.roleId
        await sql`update prism_community.birthday_runs set role_id = ${roleId} where guild_id = ${guildId} and user_id = ${userId} and year = ${today.year}`
      }
    }
    const response = await rt.discord(`/channels/${settings.channelId}/messages`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(birthdayMessage(settings, userIds, roleId)),
    }).catch(() => null)
    await response?.body?.cancel().catch(() => {})
    if (response?.ok) greeted += userIds.length
  }
  // The birthday role lasts 24 hours.
  const expired = await sql<{ guildId: string; userId: string; roleId: string; year: number }[]>`
    select guild_id as "guildId", user_id as "userId", role_id as "roleId", year from prism_community.birthday_runs
    where role_id is not null and not role_removed and created_at <= now() - interval '24 hours'
    order by created_at limit 20
  `.signal(timeout())
  for (const row of expired) {
    await changeRoles(rt, row.guildId, row.userId, [], [row.roleId], 'Prism birthday role ended').catch(() => null)
    await sql`update prism_community.birthday_runs set role_removed = true where guild_id = ${row.guildId} and user_id = ${row.userId} and year = ${row.year}`
  }
  await sql`delete from prism_community.birthday_runs where created_at < now() - interval '400 days' and (role_id is null or role_removed)`
  return greeted
}

export async function handleBirthdayCommand(rt: Runtime, ctx: InteractionContext, data: unknown, settings: CommunitySettings) {
  if (!settings.birthdays.enabled) return 'วันเกิดยังไม่ได้เปิด แอดมินเปิดได้ที่แดชบอร์ด → วันเกิดและยศชั่วคราว'
  if (ctx.member.bot) return 'บอทไม่มีวันเกิด'
  const command = parseBirthdayCommand(data)
  if (!command) return 'วันที่ไม่ถูกต้อง เช่น 31 เมษายนไม่มีจริง'
  if (command.sub === 'set') {
    await saveBirthday(rt.config, ctx.guildId, ctx.guildName, ctx.member.userId, command.day, command.month)
    return `บันทึกวันเกิดแล้ว: ${command.day} ${thaiMonths[command.month - 1]} · Prism จะอวยพรในห้อง <#${settings.birthdays.channelId}> ตอนเที่ยงคืนเวลาไทย`
  }
  if (command.sub === 'remove') return await removeBirthday(rt.config, ctx.guildId, ctx.member.userId) ? 'ลบวันเกิดของคุณแล้ว' : 'คุณยังไม่ได้บันทึกวันเกิด'
  const { upcoming } = await upcomingBirthdays(rt.config, ctx.guildId)
  if (!upcoming.length) return 'ยังไม่มีใครบันทึกวันเกิด พิมพ์ /birthday set เพื่อเพิ่มของคุณ'
  return '🎂 วันเกิดที่กำลังจะมาถึง\n' + upcoming.map(row => `• <@${row.userId}> · ${row.day} ${thaiMonths[row.month - 1]}${row.inDays === 0 ? ' · วันนี้!' : ` · อีก ${row.inDays} วัน`}`).join('\n')
}

// ---------- Timed roles ----------

export type TimedRole = { userId: string; roleId: string; expiresAt: string; grantedBy: string | null; lastError: string | null }

export async function listTimedRoles(config: DashboardConfig, guildId: string) {
  return database(config)<TimedRole[]>`
    select user_id as "userId", role_id as "roleId", expires_at::text as "expiresAt", granted_by as "grantedBy", last_error as "lastError"
    from prism_community.timed_roles where guild_id = ${guildId} order by expires_at limit 100
  `.signal(timeout())
}


/** Records a timed role (a repeat grant replaces the end time). Returns false when the server is at the limit. */
export async function recordTimedRole(config: DashboardConfig, guildId: string, guildName: string, grant: { userId: string; roleId: string; minutes: number; grantedBy: string }) {
  const sql = database(config)
  return sql.begin(async tx => {
    await ensureGuild(tx as unknown as ReturnType<typeof database>, guildId, guildName)
    await tx`select pg_advisory_xact_lock(hashtextextended('prism:timed-roles:' || ${guildId}, 0))`
    const [count] = await tx<{ n: number }[]>`select count(*)::int as n from prism_community.timed_roles where guild_id = ${guildId}
      and not (user_id = ${grant.userId} and role_id = ${grant.roleId})`
    if ((count?.n ?? 0) >= (await premiumLimits(config, guildId)).timedRoles) return false
    await tx`
      insert into prism_community.timed_roles (guild_id, user_id, role_id, expires_at, granted_by)
      values (${guildId}, ${grant.userId}, ${grant.roleId}, now() + ${grant.minutes}::int * interval '1 minute', ${grant.grantedBy})
      on conflict (guild_id, user_id, role_id) do update
        set expires_at = excluded.expires_at, granted_by = excluded.granted_by, attempts = 0, last_error = null
    `
    return true
  })
}

export async function forgetTimedRole(config: DashboardConfig, guildId: string, userId: string, roleId: string) {
  const rows = await database(config)`delete from prism_community.timed_roles where guild_id = ${guildId} and user_id = ${userId} and role_id = ${roleId} returning role_id`.signal(timeout())
  return rows.length > 0
}

/** Gives the role and records when it ends. Prism checks its own role position; the caller checks the staff member's. */
export async function grantTimedRole(rt: Runtime, guildId: string, guildName: string, grant: { userId: string; roleId: string; minutes: number; grantedBy: string }) {
  const member = await rt.discord(`/guilds/${guildId}/members/${grant.userId}`).catch(() => null)
  await member?.body?.cancel().catch(() => {})
  if (member?.status === 404) return 'That member is not in this server.'
  const problem = await changeRoles(rt, guildId, grant.userId, [grant.roleId], [], `Prism timed role (${formatDuration(grant.minutes)})`)
  if (problem) return problem
  return await recordTimedRole(rt.config, guildId, guildName, grant) ? null : 'This server has reached its timed-role limit. Remove one, or try Prism Premium for more.'
}

export async function revokeTimedRole(rt: Runtime, guildId: string, userId: string, roleId: string) {
  const problem = await changeRoles(rt, guildId, userId, [], [roleId], 'Prism timed role removed early')
  await forgetTimedRole(rt.config, guildId, userId, roleId)
  return problem
}

/** Scheduler job: removes roles whose time is up. A failure retries every 10 minutes, up to five times. */
export async function runTimedRoles(rt: Runtime) {
  const sql = database(rt.config)
  const due = await sql<{ guildId: string; userId: string; roleId: string; attempts: number }[]>`
    with due as (
      select guild_id, user_id, role_id from prism_community.timed_roles
      where expires_at <= now() and attempts < 5 order by expires_at limit 20 for update skip locked
    )
    update prism_community.timed_roles t set attempts = t.attempts + 1, expires_at = now() + interval '10 minutes'
    from due where (t.guild_id, t.user_id, t.role_id) = (due.guild_id, due.user_id, due.role_id)
    returning t.guild_id as "guildId", t.user_id as "userId", t.role_id as "roleId", t.attempts
  `.signal(timeout())
  let removed = 0
  for (const row of due) {
    const problem = await changeRoles(rt, row.guildId, row.userId, [], [row.roleId], 'Prism timed role ended').catch(() => 'Prism could not reach Discord.')
    if (!problem) {
      await sql`delete from prism_community.timed_roles where guild_id = ${row.guildId} and user_id = ${row.userId} and role_id = ${row.roleId}`
      removed++
    } else {
      await sql`update prism_community.timed_roles set last_error = ${problem.slice(0, 300)} where guild_id = ${row.guildId} and user_id = ${row.userId} and role_id = ${row.roleId}`
    }
  }
  return removed
}

/** The staff member must be able to manage the role: Manage Roles and a higher top role (the owner always can). */
async function staffCanManage(rt: Runtime, ctx: InteractionContext, roleId: string) {
  if ((ctx.member.permissions & (p.ADMINISTRATOR | p.MANAGE_ROLES)) === 0n) return 'ต้องมีสิทธิ์ Manage Roles'
  const context = await readBotContext(rt, ctx.guildId).catch(() => null)
  if (!context) return 'Prism อ่านยศของเซิร์ฟเวอร์ไม่ได้ ลองอีกครั้ง'
  const role = context.roles.find(item => item.id === roleId)
  if (!role || roleId === ctx.guildId) return 'ไม่พบยศนี้'
  if (context.ownerId !== ctx.member.userId && !roleAbove(highestRole(context.roles, ctx.member.roles), role)) return 'ยศนี้สูงกว่าหรือเท่ากับยศสูงสุดของคุณ'
  return null
}

export async function handleTimedRoleCommand(rt: Runtime, ctx: InteractionContext, data: unknown, settings: CommunitySettings) {
  if (!settings.timedRoles.enabled) return 'ยศชั่วคราวยังไม่ได้เปิด แอดมินเปิดได้ที่แดชบอร์ด → วันเกิดและยศชั่วคราว'
  if (ctx.member.bot) return 'คำสั่งนี้ใช้ได้เฉพาะทีมงาน'
  const command = parseTimedRoleCommand(data)
  if (!command) return 'ใส่สมาชิก ยศ และเวลาอย่างน้อย 1 ชั่วโมง'
  if (command.sub === 'list') {
    if ((ctx.member.permissions & (p.ADMINISTRATOR | p.MANAGE_ROLES)) === 0n) return 'ต้องมีสิทธิ์ Manage Roles'
    const rows = await listTimedRoles(rt.config, ctx.guildId)
    if (!rows.length) return 'ไม่มียศชั่วคราวที่กำลังทำงาน'
    return '⏳ ยศชั่วคราว\n' + rows.slice(0, 20).map(row => `• <@${row.userId}> · <@&${row.roleId}> · หมด <t:${Math.floor(Date.parse(row.expiresAt) / 1000)}:R>`).join('\n')
  }
  const denied = await staffCanManage(rt, ctx, command.roleId)
  if (denied) return denied
  if (command.sub === 'remove') {
    const problem = await revokeTimedRole(rt, ctx.guildId, command.userId, command.roleId)
    return problem ? thaiTimedRoleProblem(problem) : `เอายศ <@&${command.roleId}> ออกจาก <@${command.userId}> แล้ว`
  }
  const problem = await grantTimedRole(rt, ctx.guildId, ctx.guildName, { userId: command.userId, roleId: command.roleId, minutes: command.minutes, grantedBy: ctx.member.userId })
  if (problem) return thaiTimedRoleProblem(problem)
  return `ให้ยศ <@&${command.roleId}> กับ <@${command.userId}> แล้ว · หมดอายุ <t:${Math.floor(Date.now() / 1000) + command.minutes * 60}:R> (${formatDuration(command.minutes)})`
}

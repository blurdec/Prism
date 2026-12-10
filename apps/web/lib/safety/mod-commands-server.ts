import 'server-only'
import type { DashboardConfig } from '@/lib/dashboard/config'
import { changeDiscordResource, ResourceError } from '@/lib/dashboard/discord-resources'
import type { DiscordBotConfig } from '@/lib/notifications/discord'
import { commandInput } from '@/lib/community/tools'
import type { InteractionContext } from '@/lib/community/runtime'
import { readCommunitySettings } from '@/lib/community/database'
import { listCases, readSafetySettings, readWarnings, recordAudit, recordModerationCase } from './database'
import { caseReplyText, modFailureText, modSuccessText, parseCaseCommand, parseModCommand, parsePurgeCommand, parseWarnCommand, purgeTargets, warnReplyText, warningsText } from './mod-commands'
import { discordFetch } from '@/lib/notifications/discord'
import { issueWarning } from './warn-server'
import { permissionBits as p } from '@/lib/discord/permissions'

export async function handleModCommand(config: DashboardConfig, bot: DiscordBotConfig, ctx: InteractionContext,
  name: string, payload: Record<string, unknown>): Promise<string> {
  // Same rule as the built-in commands: Thai unless Discord reports an English client.
  const thai = !(typeof payload.locale === 'string' && /^en(?:-[a-z]{2})?$/i.test(payload.locale))
  const say = (th: string, en: string) => thai ? th : en
  if (ctx.member.bot) return say('บอทใช้คำสั่งนี้ไม่ได้', 'Bots cannot use this command.')
  if (name === 'warn' || name === 'warnings') return handleWarnCommand(config, bot, ctx, name, payload, thai)
  if (name === 'purge') return handlePurge(config, bot, ctx, payload, thai)
  if (name === 'case') return handleCaseCommand(config, ctx, payload, thai)
  const action = parseModCommand(name, commandInput(payload.data).values)
  if (!action && name === 'unban') return say('ระบุ ID ผู้ใช้ Discord และเหตุผล (ไม่เกิน 300 ตัวอักษร)', 'Enter the Discord user ID and a reason of up to 300 characters.')
  if (!action) return say('ระบุสมาชิก เหตุผล (ไม่เกิน 300 ตัวอักษร) และจำนวนนาทีให้ถูกต้อง', 'Choose a member, a reason of up to 300 characters and a valid number of minutes.')
  const [community, safety] = await Promise.all([
    readCommunitySettings(config, ctx.guildId).catch(() => undefined),
    readSafetySettings(config, ctx.guildId).catch(() => undefined),
  ])
  // Fail closed: without settings Prism cannot tell whether the commands are on or which roles are protected.
  if (community === undefined || safety === undefined) return say('Prism อ่านการตั้งค่าของเซิร์ฟเวอร์ไม่ได้ ลองใหม่อีกสักครู่', 'Prism could not load this server’s settings. Try again shortly.')
  if (!community?.modCommands.enabled) return say('คำสั่งดูแลสมาชิกปิดอยู่ในแดชบอร์ด', 'Moderation commands are turned off in the dashboard.')
  try {
    await changeDiscordResource(bot, ctx.guildId, ctx.member.userId, { kind: 'moderation', ...action },
      { immunityRoleIds: safety?.immunityRoles.roleIds ?? [], via: 'Prism /' + name })
  } catch (error) {
    if (error instanceof ResourceError) return modFailureText(error.message, thai)
    return say('Discord ยืนยันคำสั่งไม่ได้ ตรวจรายการเคสก่อนลองใหม่', 'Discord could not confirm the action. Check the case list before retrying.')
  }
  const recorded = await recordModerationCase(config, ctx.guildId, ctx.guildName, action, ctx.member.userId, 'command')
  const text = modSuccessText(action, thai)
  return recorded ? text : text.replace(thai ? ' บันทึกเคสแล้ว' : ' The case was recorded.', say(' แต่บันทึกเคสไม่สำเร็จ', ' The case could not be recorded.'))
}

async function handleCaseCommand(config: DashboardConfig, ctx: InteractionContext, payload: Record<string, unknown>, thai: boolean) {
  const say = (th: string, en: string) => thai ? th : en
  // Discord's command visibility can be overridden by the server. Recheck before reading private reasons.
  if ((ctx.member.permissions & (p.MODERATE_MEMBERS | p.ADMINISTRATOR)) === 0n)
    return say('ต้องมีสิทธิ์ Timeout Members เพื่อดูเคส', 'You need the Timeout Members permission to view cases.')
  const { sub, values } = commandInput(payload.data)
  const filters = parseCaseCommand(sub, values)
  if (!filters) return say('ตรวจ ID เคส ตัวกรอง หรือเลขหน้า แล้วลองอีกครั้ง', 'Check the case ID, filters, or page number and try again.')
  try {
    const community = await readCommunitySettings(config, ctx.guildId)
    if (!community?.modCommands.enabled) return say('คำสั่งดูแลสมาชิกปิดอยู่ในแดชบอร์ด', 'Moderation commands are turned off in the dashboard.')
    const data = await listCases(config, ctx.guildId, filters)
    return caseReplyText(data, filters.page, filters.pageSize, sub === 'view', thai)
  } catch {
    return say('Prism อ่านประวัติเคสไม่ได้ ลองใหม่อีกสักครู่', 'Prism could not read the case history. Try again shortly.')
  }
}

async function handleWarnCommand(config: DashboardConfig, bot: DiscordBotConfig, ctx: InteractionContext, name: 'warn' | 'warnings',
  payload: Record<string, unknown>, thai: boolean): Promise<string> {
  const say = (th: string, en: string) => thai ? th : en
  const command = parseWarnCommand(name, commandInput(payload.data).values)
  if (!command) return say('ระบุสมาชิกและเหตุผล (ไม่เกิน 300 ตัวอักษร)', 'Choose a member and a reason of up to 300 characters.')
  const [community, safety] = await Promise.all([
    readCommunitySettings(config, ctx.guildId).catch(() => undefined),
    readSafetySettings(config, ctx.guildId).catch(() => undefined),
  ])
  if (community === undefined || safety === undefined) return say('Prism อ่านการตั้งค่าของเซิร์ฟเวอร์ไม่ได้ ลองใหม่อีกสักครู่', 'Prism could not load this server’s settings. Try again shortly.')
  if (!community?.modCommands.enabled) return say('คำสั่งดูแลสมาชิกปิดอยู่ในแดชบอร์ด', 'Moderation commands are turned off in the dashboard.')
  if (command.kind === 'warnings') {
    // Discord hides the command from members without Timeout Members; check again in case a server override shows it.
    if ((ctx.member.permissions & (p.MODERATE_MEMBERS | p.ADMINISTRATOR)) === 0n)
      return say('ต้องมีสิทธิ์ Timeout Members เพื่อดูประวัติคำเตือน', 'You need the Timeout Members permission to view warnings.')
    const rule = safety?.warnEscalation
    const windowDays = rule?.enabled ? rule.windowDays : null
    const data = await readWarnings(config, ctx.guildId, command.userId, windowDays ?? 30).catch(() => null)
    if (!data) return say('Prism อ่านประวัติคำเตือนไม่ได้ ลองใหม่อีกสักครู่', 'Prism could not read the warnings. Try again shortly.')
    return warningsText(command.userId, data, windowDays, thai)
  }
  try {
    const result = await issueWarning(config, bot, { guildId: ctx.guildId, guildName: ctx.guildName, actorId: ctx.member.userId,
      userId: command.userId, reason: command.reason, notify: command.notify, source: 'command' })
    if (!result.ok) return modFailureText(result.message, thai)
    return warnReplyText(command.userId, result.notified, result.escalation, thai)
  } catch {
    return say('Discord หรือฐานข้อมูลเคสยืนยันไม่ได้ ตรวจรายการเคสก่อนลองใหม่', 'Could not reach Discord or the case database. Check the case list before retrying.')
  }
}

async function handlePurge(config: DashboardConfig, bot: DiscordBotConfig, ctx: InteractionContext, payload: Record<string, unknown>, thai: boolean): Promise<string> {
  const say = (th: string, en: string) => thai ? th : en
  const command = parsePurgeCommand(commandInput(payload.data).values)
  if (!command) return say('ระบุจำนวนข้อความ 1–100', 'Choose between 1 and 100 messages.')
  // Discord hides the command from members without Manage Messages; check again in case a server override shows it.
  if ((ctx.member.permissions & (p.MANAGE_MESSAGES | p.ADMINISTRATOR)) === 0n)
    return say('ต้องมีสิทธิ์ Manage Messages เพื่อลบข้อความ', 'You need the Manage Messages permission to delete messages.')
  const community = await readCommunitySettings(config, ctx.guildId).catch(() => undefined)
  if (community === undefined) return say('Prism อ่านการตั้งค่าของเซิร์ฟเวอร์ไม่ได้ ลองใหม่อีกสักครู่', 'Prism could not load this server’s settings. Try again shortly.')
  if (!community?.modCommands.enabled) return say('คำสั่งดูแลสมาชิกปิดอยู่ในแดชบอร์ด', 'Moderation commands are turned off in the dashboard.')
  const listed = await discordFetch(bot, `/channels/${ctx.channelId}/messages?limit=${command.amount}`).catch(() => null)
  if (!listed?.ok) {
    await listed?.body?.cancel().catch(() => {})
    return say('Prism อ่านข้อความในห้องนี้ไม่ได้ ตรวจสิทธิ์ View Channel และ Read Message History', 'Prism could not read this channel. Check its View Channel and Read Message History permissions.')
  }
  const messages = await listed.json().catch(() => null)
  const { ids, tooOld } = purgeTargets(Array.isArray(messages) ? messages : [], command)
  if (!ids.length) return say('ไม่มีข้อความที่ลบได้ (ลบได้เฉพาะข้อความอายุไม่เกิน 14 วันและไม่ได้ปักหมุด)', 'No messages to delete. Only unpinned messages under 14 days old can be deleted.')
  const reason = { 'X-Audit-Log-Reason': encodeURIComponent(`Prism /purge by ${ctx.member.userId}`) }
  const deleted = ids.length === 1
    ? await discordFetch(bot, `/channels/${ctx.channelId}/messages/${ids[0]}`, { method: 'DELETE', headers: reason }).catch(() => null)
    : await discordFetch(bot, `/channels/${ctx.channelId}/messages/bulk-delete`, {
      method: 'POST', headers: { 'Content-Type': 'application/json', ...reason }, body: JSON.stringify({ messages: ids }),
    }).catch(() => null)
  await deleted?.body?.cancel().catch(() => {})
  if (!deleted?.ok) return say('Discord ไม่ยอมให้ลบ ตรวจสิทธิ์ Manage Messages ของ Prism ในห้องนี้', 'Discord did not allow the deletion. Check Prism’s Manage Messages permission in this channel.')
  await recordAudit(config, ctx.guildId, ctx.guildName, { actorId: ctx.member.userId, eventType: 'purge.messages',
    details: { channelId: ctx.channelId, count: ids.length, ...(command.userId && { targetId: command.userId }), source: 'command' } }, undefined, 120).catch(() => {})
  const skipped = tooOld ? say(` ข้าม ${tooOld} ข้อความที่เก่ากว่า 14 วัน`, ` Skipped ${tooOld} older than 14 days.`) : ''
  return say(`ลบ ${ids.length} ข้อความแล้ว`, `Deleted ${ids.length} message${ids.length === 1 ? '' : 's'}.`) + skipped
}

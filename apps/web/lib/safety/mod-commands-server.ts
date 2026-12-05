import 'server-only'
import type { DashboardConfig } from '@/lib/dashboard/config'
import { changeDiscordResource, ResourceError } from '@/lib/dashboard/discord-resources'
import type { DiscordBotConfig } from '@/lib/notifications/discord'
import { commandInput } from '@/lib/community/tools'
import type { InteractionContext } from '@/lib/community/runtime'
import { readCommunitySettings } from '@/lib/community/database'
import { caseTypeFor } from './cases'
import { readSafetySettings, recordAudit } from './database'
import { modFailureText, modSuccessText, parseModCommand } from './mod-commands'

export async function handleModCommand(config: DashboardConfig, bot: DiscordBotConfig, ctx: InteractionContext,
  name: string, payload: Record<string, unknown>): Promise<string> {
  // Same rule as the built-in commands: Thai unless Discord reports an English client.
  const thai = !(typeof payload.locale === 'string' && /^en(?:-[a-z]{2})?$/i.test(payload.locale))
  const say = (th: string, en: string) => thai ? th : en
  if (ctx.member.bot) return say('บอทใช้คำสั่งนี้ไม่ได้', 'Bots cannot use this command.')
  const action = parseModCommand(name, commandInput(payload.data).values)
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
      { immunityRoleIds: safety?.immunityRoles.roleIds ?? [], via: 'Prism /' + action.action })
  } catch (error) {
    if (error instanceof ResourceError) return modFailureText(error.message, thai)
    return say('Discord ยืนยันคำสั่งไม่ได้ ตรวจรายการเคสก่อนลองใหม่', 'Discord could not confirm the action. Check the case list before retrying.')
  }
  const type = caseTypeFor(action.action, action.minutes)
  const recorded = await recordAudit(config, ctx.guildId, ctx.guildName, { actorId: ctx.member.userId, eventType: 'moderation.' + type,
    details: { targetId: action.userId, reason: action.reason, source: 'command', ...(type === 'timeout' && { minutes: action.minutes }) } }, undefined, 120)
    .then(() => true, () => false)
  const text = modSuccessText(action, thai)
  return recorded ? text : text.replace(thai ? ' บันทึกเคสแล้ว' : ' The case was recorded.', say(' แต่บันทึกเคสไม่สำเร็จ', ' The case could not be recorded.'))
}

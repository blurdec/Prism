import 'server-only'
import { permissionBits as p } from '../discord/permissions'
import { readInviteTracking } from '../dashboard/invite-tracking-server'
import { parseGiveawayCommand } from './activity-slash'
import { finishGiveaway, type InteractionContext, type Runtime } from './runtime'
import { commandInput } from './tools'

export async function handleActivitySlash(rt: Runtime, ctx: InteractionContext, name: string, data: unknown) {
  const say = (th: string, en: string) => ctx.locale === 'en' ? en : th
  if (ctx.member.bot) return say('คำสั่งนี้สำหรับสมาชิก', 'This command is for members.')
  if (name === 'giveaway') {
    if ((ctx.member.permissions & (p.MANAGE_GUILD | p.ADMINISTRATOR)) === 0n)
      return say('ต้องมีสิทธิ์จัดการเซิร์ฟเวอร์', 'You need Manage Server.')
    const action = parseGiveawayCommand(data)
    if (!action) return say('ใช้หมายเลขจากรายการกิฟอะเวย์ในแดชบอร์ด', 'Use the giveaway number shown in the dashboard.')
    const result = await finishGiveaway(rt, ctx.guildId, action.giveawayId, action.mode, ctx.member.userId)
    if (!result) return action.mode === 'end'
      ? say('ไม่พบกิฟอะเวย์ที่กำลังเปิดรับตามหมายเลขนี้', 'No running giveaway has that number.')
      : say('ไม่พบกิฟอะเวย์ที่ปิดแล้ว หรือไม่มีผู้เข้าร่วมที่สุ่มแทนได้', 'No ended giveaway has that number, or no replacement entrants are eligible.')
    return result.announcementPosted
      ? say(`บันทึกผลกิฟอะเวย์ #${result.id} และประกาศใน <#${result.channelId}> แล้ว`, `Results for giveaway #${result.id} were posted in <#${result.channelId}>.`)
      : say(`บันทึกผลกิฟอะเวย์ #${result.id} แล้ว แต่โพสต์ประกาศไม่สำเร็จ ดูผลในแดชบอร์ด`, `Results for giveaway #${result.id} were saved. The announcement failed. See the results in the dashboard.`)
  }

  if (name === 'invite' && commandInput(data).sub !== 'leaderboard')
    return say('ใช้ /invite leaderboard เพื่อดูอันดับ', 'Use /invite leaderboard to see the ranking.')
  const report = await readInviteTracking(rt.config, ctx.guildId, ctx.member.userId)
  const url = new URL(`/dashboard/${ctx.guildId}?view=invite-tracking`, rt.origin)
  const link = `[Invites · คำเชิญ](<${url}>)`
  if (!report.enabled)
    return say(`การติดตามคำเชิญยังปิดอยู่ ให้ผู้จัดการเซิร์ฟเวอร์เปิดที่ ${link}`, `Invite tracking is off. A server manager can enable it in ${link}.`)
  const window = say('ย้อนหลัง 30 วัน · นับเฉพาะคำเชิญที่จับคู่ได้', 'Last 30 days · inferred invite matches')
  if (name === 'invites') return `**${window}**\n${say(`คำเชิญของคุณ ${report.personal} ครั้ง`, `Your matched invites: ${report.personal}`)}\n${link}`
  const ranking = report.inviters.map(({ id, joins }, index) => `${index + 1}. <@${id}> · ${joins}`)
  return [`**${window}**`, ...ranking, !ranking.length && say('ยังไม่มีคำเชิญที่จับคู่ได้', 'No invites have been matched yet.'), link].filter(Boolean).join('\n')
}

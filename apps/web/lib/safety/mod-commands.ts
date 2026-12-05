import { permissionBits as p } from '../discord/permissions'
import type { GuildCommand } from '../community/tools'
import { isSnowflake } from '../../types/discord'
import { cleanReason } from './cases'

// Slash commands for member actions. They reuse the dashboard's checks (both the moderator and Prism need the
// permission and must outrank the member; the owner, Prism, the moderator and protected roles are never targets).
export const modCommandNames = ['timeout', 'kick', 'ban'] as const
export type ModCommandName = typeof modCommandNames[number]
export const maxTimeoutMinutes = 40_320 // Discord's limit: 28 days

const member = { type: 6, name: 'member', description: 'Member to act on', required: true }
const reason = { type: 3, name: 'reason', description: 'Shown in the Discord audit log and the case list', required: true, min_length: 1, max_length: 300 }

export const moderationCommands: GuildCommand[] = [
  { name: 'timeout', description: 'Time out a member (0 minutes removes a timeout)', default_member_permissions: String(p.MODERATE_MEMBERS),
    options: [member, { type: 4, name: 'minutes', description: '1–40320 minutes, or 0 to remove', required: true, min_value: 0, max_value: maxTimeoutMinutes }, reason] },
  { name: 'kick', description: 'Remove a member from the server', default_member_permissions: String(p.KICK_MEMBERS), options: [member, reason] },
  { name: 'ban', description: 'Ban a member from the server', default_member_permissions: String(p.BAN_MEMBERS), options: [member, reason] },
]

export function isModCommand(name: string): name is ModCommandName {
  return modCommandNames.some(item => item === name)
}

export type ModAction = { action: ModCommandName; userId: string; minutes: number; reason: string }

/** Reads the command options Discord sent. Returns null when anything is missing or out of range. */
export function parseModCommand(name: string, values: Record<string, string | number | boolean>): ModAction | null {
  if (!isModCommand(name) || !isSnowflake(values.member)) return null
  const note = cleanReason(values.reason)
  if (!note) return null
  const minutes = name === 'timeout' ? values.minutes : 0
  if (typeof minutes !== 'number' || !Number.isInteger(minutes) || minutes < 0 || minutes > maxTimeoutMinutes) return null
  return { action: name, userId: values.member, minutes, reason: note }
}

type Copy = { th: string; en: string }
const done: Record<ModCommandName | 'untimeout', Copy> = {
  timeout: { th: 'จำกัดสิทธิ์ <@{user}> {minutes} นาทีแล้ว', en: 'Timed out <@{user}> for {minutes} minutes.' },
  untimeout: { th: 'ยกเลิกการจำกัดสิทธิ์ <@{user}> แล้ว', en: 'Removed the timeout for <@{user}>.' },
  kick: { th: 'นำ <@{user}> ออกจากเซิร์ฟเวอร์แล้ว', en: 'Kicked <@{user}>.' },
  ban: { th: 'แบน <@{user}> แล้ว', en: 'Banned <@{user}>.' },
}

export function modSuccessText(action: ModAction, thai: boolean) {
  const copy = done[action.action === 'timeout' && action.minutes === 0 ? 'untimeout' : action.action]
  return (thai ? copy.th : copy.en).replace('{user}', action.userId).replace('{minutes}', String(action.minutes))
    + (thai ? ' บันทึกเคสแล้ว' : ' The case was recorded.')
}

// Thai versions of the reasons the shared moderation check can give. Unknown messages fall back to English.
const thaiReasons: Record<string, string> = {
  'Your account and Prism both need the relevant moderation permission.': 'ทั้งคุณและ Prism ต้องมีสิทธิ์ดูแลสมาชิกสำหรับคำสั่งนี้',
  'Choose another member below both your highest role and Prism’s highest role.': 'เลือกสมาชิกที่ยศต่ำกว่ายศสูงสุดของคุณและของ Prism (ทำกับเจ้าของเซิร์ฟเวอร์ Prism หรือตัวเองไม่ได้)',
  'This member has a protected role. Remove it from Protected roles first if the action is intended.': 'สมาชิกคนนี้มียศที่ตั้งเป็น Protected roles ในแดชบอร์ด',
  'Discord does not allow timeouts for administrators.': 'Discord ไม่อนุญาตให้จำกัดสิทธิ์ผู้ที่มี Administrator',
  'Prism or your account cannot access this server.': 'Prism หรือบัญชีของคุณเข้าถึงเซิร์ฟเวอร์นี้ไม่ได้',
  'Discord is limiting requests. Refresh before retrying.': 'Discord จำกัดจำนวนคำขออยู่ ลองใหม่อีกสักครู่',
  'Discord denied the operation or the resource was removed.': 'Discord ปฏิเสธคำสั่ง หรือสมาชิกออกจากเซิร์ฟเวอร์แล้ว',
}

export function modFailureText(message: string, thai: boolean) {
  return thai ? thaiReasons[message] ?? message : message
}

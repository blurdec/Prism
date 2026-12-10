import { permissionBits as p } from '../discord/permissions'
import type { GuildCommand } from '../community/tools'
import { isSnowflake } from '../../types/discord'
import { caseLabels, caseTypes, cleanReason, isCaseId, maxCasePage, parseCaseFilters, thaiCaseLabels, type CaseType } from './cases'
import type { AuditRow } from './database'

// Slash commands for member actions. They reuse the dashboard's checks (both the moderator and Prism need the
// permission and must outrank the member; the owner, Prism, the moderator and protected roles are never targets).
export const modCommandNames = ['timeout', 'kick', 'ban', 'unban'] as const
export type ModCommandName = typeof modCommandNames[number]
// /warn and /warns ride on the same switch; they record and read warning cases instead of changing the member.
export const warnCommandNames = ['warn', 'warnings'] as const
export const moderationCommandNames = [...modCommandNames, ...warnCommandNames, 'purge', 'untimeout', 'case'] as const
export const maxTimeoutMinutes = 40_320 // Discord's limit: 28 days

const member = { type: 6, name: 'member', description: 'Member to act on', required: true }
const reason = { type: 3, name: 'reason', description: 'Shown in the Discord audit log and the case list', required: true, min_length: 1, max_length: 300 }

export const moderationCommands: GuildCommand[] = [
  { name: 'timeout', description: 'Time out a member (0 minutes removes a timeout)', default_member_permissions: String(p.MODERATE_MEMBERS),
    options: [member, { type: 4, name: 'minutes', description: '1–40320 minutes, or 0 to remove', required: true, min_value: 0, max_value: maxTimeoutMinutes }, reason] },
  { name: 'kick', description: 'Remove a member from the server', default_member_permissions: String(p.KICK_MEMBERS), options: [member, reason] },
  { name: 'ban', description: 'Ban a member from the server', default_member_permissions: String(p.BAN_MEMBERS), options: [member, reason] },
  { name: 'warn', description: 'Record a warning in the member’s case history', default_member_permissions: String(p.MODERATE_MEMBERS),
    options: [member, reason, { type: 5, name: 'dm', description: 'Send the member a DM with the reason (default: yes)', required: false }] },
  { name: 'warnings', description: 'See a member’s recent warnings', default_member_permissions: String(p.MODERATE_MEMBERS), options: [{ ...member, description: 'Member to look up' }] },
  { name: 'purge', description: 'Delete recent messages in this channel (up to 100, under 14 days old)', default_member_permissions: String(p.MANAGE_MESSAGES),
    options: [
      { type: 4, name: 'amount', description: 'How many messages to check, 1–100', required: true, min_value: 1, max_value: 100 },
      { type: 6, name: 'member', description: 'Only delete messages from this member' },
      { type: 5, name: 'bots', description: 'Only delete messages from bots' },
    ] },
  { name: 'untimeout', description: 'Remove a member’s timeout', default_member_permissions: String(p.MODERATE_MEMBERS), options: [member, reason] },
  { name: 'unban', description: 'Remove a user’s server ban', default_member_permissions: String(p.BAN_MEMBERS),
    options: [{ type: 3, name: 'user', description: 'Discord user ID from Server Settings → Bans', required: true, min_length: 17, max_length: 20 }, reason] },
  { name: 'case', description: 'Read the server’s moderation case history', default_member_permissions: String(p.MODERATE_MEMBERS), options: [
    { type: 1, name: 'view', description: 'View a case by its ID', options: [
      { type: 3, name: 'id', description: 'Case ID shown in /case list or the dashboard', required: true, min_length: 1, max_length: 19 },
    ] },
    { type: 1, name: 'list', description: 'List the latest moderation cases', options: [
      { ...member, required: false, description: 'Filter to one member' },
      { type: 3, name: 'type', description: 'Filter by action', choices: caseTypes.map(value => ({ name: caseLabels[value], value })) },
      { type: 4, name: 'page', description: 'Page number', min_value: 1, max_value: maxCasePage },
    ] },
  ] },
]

export type PurgeCommand = { amount: number; userId: string | null; botsOnly: boolean }

export function parsePurgeCommand(values: Record<string, string | number | boolean>): PurgeCommand | null {
  const amount = values.amount
  if (typeof amount !== 'number' || !Number.isInteger(amount) || amount < 1 || amount > 100) return null
  if (values.member !== undefined && !isSnowflake(values.member)) return null
  return { amount, userId: typeof values.member === 'string' ? values.member : null, botsOnly: values.bots === true }
}

// Discord bulk-deletes only messages younger than 14 days; keep a minute of margin. Pinned messages are kept.
const bulkAgeLimit = 14 * 86_400_000 - 60_000

/** Picks the message IDs /purge may delete from the newest `amount` messages Discord returned. */
export function purgeTargets(messages: unknown[], command: PurgeCommand, now = Date.now()) {
  const ids: string[] = []
  let tooOld = 0
  for (const message of messages.slice(0, command.amount)) {
    if (typeof message !== 'object' || message === null) continue
    const { id, timestamp, author, pinned } = message as { id?: unknown; timestamp?: unknown; author?: { id?: unknown; bot?: unknown }; pinned?: unknown }
    if (!isSnowflake(id) || typeof timestamp !== 'string' || pinned === true) continue
    if (command.userId && author?.id !== command.userId) continue
    if (command.botsOnly && author?.bot !== true) continue
    if (now - Date.parse(timestamp) > bulkAgeLimit) { tooOld++; continue }
    ids.push(id)
  }
  return { ids, tooOld }
}

export function isModerationCommand(name: string): name is typeof moderationCommandNames[number] {
  return moderationCommandNames.some(item => item === name)
}

export type WarnCommand = { kind: 'warn'; userId: string; reason: string; notify: boolean } | { kind: 'warnings'; userId: string }

export function parseWarnCommand(name: string, values: Record<string, string | number | boolean>): WarnCommand | null {
  if (!isSnowflake(values.member)) return null
  if (name === 'warnings') return { kind: 'warnings', userId: values.member }
  if (name !== 'warn') return null
  const note = cleanReason(values.reason)
  return note ? { kind: 'warn', userId: values.member, reason: note, notify: values.dm !== false } : null
}

export function isModCommand(name: string): name is ModCommandName {
  return modCommandNames.some(item => item === name)
}

export type ModAction = { action: ModCommandName; userId: string; minutes: number; reason: string }

/** Reads the command options Discord sent. Returns null when anything is missing or out of range. */
export function parseModCommand(name: string, values: Record<string, string | number | boolean>): ModAction | null {
  const action = name === 'untimeout' ? 'timeout' : name
  const userId = action === 'unban' ? values.user : values.member
  if (!isModCommand(action) || !isSnowflake(userId)) return null
  const note = cleanReason(values.reason)
  if (!note) return null
  const minutes = name === 'timeout' ? values.minutes : 0
  if (typeof minutes !== 'number' || !Number.isInteger(minutes) || minutes < 0 || minutes > maxTimeoutMinutes) return null
  return { action, userId, minutes, reason: note }
}

type Copy = { th: string; en: string }
const done: Record<ModCommandName | 'untimeout', Copy> = {
  timeout: { th: 'จำกัดสิทธิ์ <@{user}> {minutes} นาทีแล้ว', en: 'Timed out <@{user}> for {minutes} minutes.' },
  untimeout: { th: 'ยกเลิกการจำกัดสิทธิ์ <@{user}> แล้ว', en: 'Removed the timeout for <@{user}>.' },
  kick: { th: 'นำ <@{user}> ออกจากเซิร์ฟเวอร์แล้ว', en: 'Kicked <@{user}>.' },
  ban: { th: 'แบน <@{user}> แล้ว', en: 'Banned <@{user}>.' },
  unban: { th: 'ปลดแบน <@{user}> แล้ว', en: 'Unbanned <@{user}>.' },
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
  'Prism can’t see this server. Add Prism (or re-add it if it was removed), then refresh.': 'Prism เข้าถึงเซิร์ฟเวอร์นี้ไม่ได้ เพิ่ม Prism เข้าเซิร์ฟเวอร์ (หรือเพิ่มใหม่ถ้าถูกนำออก) แล้วรีเฟรช',
  'You need the Timeout Members permission to warn members.': 'ต้องมีสิทธิ์ Timeout Members เพื่อเตือนสมาชิก',
  'That member is not in this server.': 'สมาชิกคนนี้ไม่อยู่ในเซิร์ฟเวอร์',
  'Choose another member. You cannot warn yourself, the server owner, or Prism.': 'เลือกสมาชิกคนอื่น เตือนตัวเอง เจ้าของเซิร์ฟเวอร์ หรือ Prism ไม่ได้',
  'Choose a member below your highest role.': 'เลือกสมาชิกที่ยศต่ำกว่ายศสูงสุดของคุณ',
  'This member has a protected role.': 'สมาชิกคนนี้มียศที่ตั้งเป็น Protected roles ในแดชบอร์ด',
  'This user is not banned from the server.': 'ผู้ใช้นี้ไม่ได้ถูกแบนจากเซิร์ฟเวอร์',
  'Discord could not confirm the action.': 'Discord ยืนยันคำสั่งไม่ได้',
}

const punishments = { timeout: { th: 'จำกัดสิทธิ์ {minutes} นาที', en: 'a {minutes}-minute timeout' }, kick: { th: 'นำออกจากเซิร์ฟเวอร์', en: 'a kick' }, ban: { th: 'แบน', en: 'a ban' } }

/** Reply for /warn, including what automatic punishment did, if it ran. */
export function warnReplyText(userId: string, notified: boolean | null,
  escalation: { action: 'timeout' | 'kick' | 'ban'; minutes: number; warnings: number; applied: boolean; problem: string | null } | null, thai: boolean) {
  const parts = [thai ? `บันทึกคำเตือน <@${userId}> แล้ว` : `Warned <@${userId}>. The case was recorded.`]
  if (notified === false) parts.push(thai ? 'ส่ง DM ไม่สำเร็จ (สมาชิกอาจปิด DM)' : 'Discord did not deliver the DM; the member may limit DMs.')
  if (escalation) {
    const what = punishments[escalation.action][thai ? 'th' : 'en'].replace('{minutes}', String(escalation.minutes))
    parts.push(escalation.applied
      ? (thai ? `ครบ ${escalation.warnings} คำเตือน ลงโทษอัตโนมัติ: ${what}` : `${escalation.warnings} warnings reached, so Prism applied ${what}.`)
      : (thai ? `ครบ ${escalation.warnings} คำเตือน แต่ลงโทษอัตโนมัติ (${what}) ไม่สำเร็จ: ${modFailureText(escalation.problem ?? '', true)}`
        : `${escalation.warnings} warnings reached, but Prism could not apply ${what}: ${escalation.problem}`))
  }
  return parts.join(' ')
}

/** Reply for /warns. */
export function warningsText(userId: string, data: { warnings: { id: string; reason: string | null; createdAt: string }[]; total: number; recent: number },
  windowDays: number | null, thai: boolean) {
  if (!data.total) return thai ? `<@${userId}> ยังไม่มีคำเตือน` : `<@${userId}> has no warnings.`
  const head = thai ? `<@${userId}> มีคำเตือนทั้งหมด ${data.total} ครั้ง` : `<@${userId}> has ${data.total} warning${data.total === 1 ? '' : 's'}`
  const window = windowDays === null ? '' : thai ? ` (${data.recent} ครั้งใน ${windowDays} วันล่าสุด)` : ` (${data.recent} in the last ${windowDays} days)`
  const lines = data.warnings.map(row => `#${row.id} · <t:${Math.floor(new Date(row.createdAt).getTime() / 1000)}:d> · ${(row.reason ?? '').slice(0, 120)}`)
  return [head + window + (thai ? '' : '.'), ...lines].join('\n')
}

export function modFailureText(message: string, thai: boolean) {
  return thai ? thaiReasons[message] ?? message : message
}

export function parseCaseCommand(sub: string | null, values: Record<string, string | number | boolean>) {
  const params = new URLSearchParams()
  if (sub === 'view' && isCaseId(values.id)) {
    params.set('id', values.id)
  } else if (sub === 'list') {
    for (const key of ['member', 'type', 'page'] as const) {
      if (values[key] !== undefined) params.set(key, String(values[key]))
    }
  } else return null
  const filters = parseCaseFilters(params)
  return filters && { ...filters, pageSize: sub === 'view' ? 1 : 8 }
}

export function caseReplyText(data: { cases: AuditRow[]; total: number }, page: number, pageSize: number, single: boolean, thai: boolean) {
  const say = (th: string, en: string) => thai ? th : en
  if (!data.cases.length) return single ? say('ไม่พบเคสนี้ในเซิร์ฟเวอร์', 'This case was not found in this server.')
    : data.total ? say('หน้านี้ไม่มีเคส ลองใช้เลขหน้าที่น้อยลง', 'There are no cases on this page. Try a lower page number.')
      : say('ไม่พบเคสที่ตรงกับตัวกรอง', 'No cases match these filters.')
  const lines = data.cases.map(row => {
    const type = (row.eventType.split('.')[1] ?? '') as CaseType
    const label = (thai ? thaiCaseLabels : caseLabels)[type] ?? type
    const target = isSnowflake(row.details.targetId) ? `<@${row.details.targetId}>` : say('ไม่ทราบสมาชิก', 'Unknown member')
    const moderator = isSnowflake(row.actorId) ? `<@${row.actorId}>` : 'Prism'
    const timestamp = `<t:${Math.floor(new Date(row.createdAt).getTime() / 1000)}:${single ? 'f' : 'd'}>`
    const reason = typeof row.details.reason === 'string' && row.details.reason.trim()
      ? row.details.reason.replace(/\s+/g, ' ').slice(0, single ? 300 : 90) : say('ไม่มีเหตุผลในบันทึก', 'No reason recorded')
    const duration = type === 'timeout' && typeof row.details.minutes === 'number' ? ` · ${row.details.minutes} ${say('นาที', 'min')}` : ''
    const line = `#${row.id} · ${label}${duration} · ${target} · ${timestamp}`
    return single ? `${line}\n${say('ผู้ดำเนินการ', 'Moderator')} · ${moderator}\n${say('เหตุผล', 'Reason')} · ${reason}` : `${line} · ${reason}`
  })
  if (single) return lines[0]!
  const pages = Math.min(maxCasePage, Math.ceil(data.total / pageSize))
  return [say(`เคสดูแลสมาชิก · หน้า ${page}/${pages} · ${data.total} เคส`, `Moderation cases · page ${page}/${pages} · ${data.total} cases`), ...lines].join('\n')
}

import { isSnowflake } from '../../types/discord'
import type { BirthdaySettings } from './settings'
import { commandInput, type GuildCommand } from './tools'

// /birthday and /temprole: commands, option parsing and the date maths. Database and Discord calls are in
// birthdays-server.ts so these can be unit-tested.

export const birthdayCommand: GuildCommand = {
  name: 'birthday', description: 'Save your birthday so the server can celebrate it',
  options: [
    { type: 1, name: 'set', description: 'Save your birthday (day and month only)', options: [
      { type: 4, name: 'day', description: 'Day (1–31)', required: true, min_value: 1, max_value: 31 },
      { type: 4, name: 'month', description: 'Month (1–12)', required: true, min_value: 1, max_value: 12 },
    ] },
    { type: 1, name: 'remove', description: 'Remove your saved birthday' },
    { type: 1, name: 'list', description: 'The next birthdays in this server' },
  ],
}

export const timedRoleCommand: GuildCommand = {
  name: 'temprole', description: 'Give a role that Prism removes automatically when the time is up',
  options: [
    { type: 1, name: 'add', description: 'Give a member a role for a set time', options: [
      { type: 6, name: 'member', description: 'Who gets the role', required: true },
      { type: 8, name: 'role', description: 'The role to give', required: true },
      { type: 4, name: 'days', description: 'Days (0–365)', required: true, min_value: 0, max_value: 365 },
      { type: 4, name: 'hours', description: 'Extra hours (0–23)', required: false, min_value: 0, max_value: 23 },
    ] },
    { type: 1, name: 'remove', description: 'Take a timed role back now', options: [
      { type: 6, name: 'member', description: 'The member', required: true },
      { type: 8, name: 'role', description: 'The role', required: true },
    ] },
    { type: 1, name: 'list', description: 'Timed roles that are still running' },
  ],
}

const daysIn = [31, 29, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31]
export const validBirthday = (day: number, month: number) =>
  Number.isInteger(day) && Number.isInteger(month) && month >= 1 && month <= 12 && day >= 1 && day <= daysIn[month - 1]!

export type BirthdayCommand = { sub: 'set'; day: number; month: number } | { sub: 'remove' } | { sub: 'list' }
export function parseBirthdayCommand(data: unknown): BirthdayCommand | null {
  const { sub, values } = commandInput(data)
  if (sub === 'remove' || sub === 'list') return { sub }
  const day = Number(values.day), month = Number(values.month)
  return sub === 'set' && validBirthday(day, month) ? { sub, day, month } : null
}

export type TimedRoleCommand =
  | { sub: 'add'; userId: string; roleId: string; minutes: number }
  | { sub: 'remove'; userId: string; roleId: string }
  | { sub: 'list' }
export function parseTimedRoleCommand(data: unknown): TimedRoleCommand | null {
  const { sub, values } = commandInput(data)
  if (sub === 'list') return { sub }
  const userId = values.member, roleId = values.role
  if (!isSnowflake(userId) || !isSnowflake(roleId)) return null
  if (sub === 'remove') return { sub, userId, roleId }
  const days = values.days, hours = values.hours ?? 0
  if (sub !== 'add' || typeof days !== 'number' || typeof hours !== 'number' || !Number.isInteger(days) || !Number.isInteger(hours)
    || days < 0 || days > 365 || hours < 0 || hours > 23 || days * 24 + hours < 1) return null
  return { sub, userId, roleId, minutes: (days * 24 + hours) * 60 }
}

/** Today in Bangkok. 29 February birthdays are celebrated on 28 February in other years. */
export function bangkokToday(now: Date) {
  const local = new Date(now.getTime() + 7 * 3_600_000)
  const year = local.getUTCFullYear(), month = local.getUTCMonth() + 1, day = local.getUTCDate()
  const leap = (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0
  return { year, month, day, includeLeapDay: !leap && month === 2 && day === 28 }
}

/** Days until the next birthday, counted from a Bangkok date (0 = today). */
export function daysUntil(birthday: { month: number; day: number }, today: { year: number; month: number; day: number }) {
  const start = Date.UTC(today.year, today.month - 1, today.day)
  for (const year of [today.year, today.year + 1, today.year + 2, today.year + 3, today.year + 4]) {
    const leap = (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0
    const day = birthday.month === 2 && birthday.day === 29 && !leap ? 28 : birthday.day
    const date = Date.UTC(year, birthday.month - 1, day)
    if (date >= start) return Math.round((date - start) / 86_400_000)
  }
  return 366
}

export const thaiMonths = ['ม.ค.', 'ก.พ.', 'มี.ค.', 'เม.ย.', 'พ.ค.', 'มิ.ย.', 'ก.ค.', 'ส.ค.', 'ก.ย.', 'ต.ค.', 'พ.ย.', 'ธ.ค.']

/** The greeting for everyone celebrating today in one server. Only those members are mentioned. */
export function birthdayMessage(settings: Pick<BirthdaySettings, 'message' | 'color'>, userIds: string[], roleId: string | null) {
  const members = userIds.map(id => `<@${id}>`).join(' ')
  const description = settings.message.replaceAll('{members}', members).replaceAll('{member}', members).replaceAll('{count}', String(userIds.length))
  return {
    content: members,
    embeds: [{
      title: '🎂 วันเกิด · Happy birthday',
      description: (description + (roleId ? `\n\nได้รับยศ <@&${roleId}> วันนี้ทั้งวัน` : '')).slice(0, 4096),
      color: Number.parseInt(settings.color.slice(1), 16),
    }],
    allowed_mentions: { users: userIds.slice(0, 100), parse: [] },
  }
}

export function formatDuration(minutes: number) {
  const days = Math.floor(minutes / 1440), hours = Math.round((minutes % 1440) / 60)
  return [days && `${days} วัน`, hours && `${hours} ชั่วโมง`].filter(Boolean).join(' ') || 'ไม่ถึง 1 ชั่วโมง'
}

// /temprole replies in Thai: the shared role helpers answer in English for the dashboard. Unknown messages stay as they are.
const timedRoleThai: Record<string, string> = {
  'That member is not in this server.': 'สมาชิกคนนี้ไม่อยู่ในเซิร์ฟเวอร์',
  'Prism could not read the server roles.': 'Prism อ่านรายการยศของเซิร์ฟเวอร์ไม่ได้',
  'Prism needs Manage Roles.': 'Prism ต้องมีสิทธิ์ Manage Roles',
  'This server has reached its timed-role limit. Remove one, or try Prism Premium for more.': 'เซิร์ฟเวอร์นี้มียศชั่วคราวครบจำนวนแล้ว เอาออกหนึ่งอัน หรือใช้ Prism Premium เพื่อเพิ่ม',
}
export function thaiTimedRoleProblem(problem: string) {
  if (problem.startsWith('Some roles cannot be given: ')) return 'ให้ยศบางยศไม่ได้: ' + problem.slice('Some roles cannot be given: '.length)
  return timedRoleThai[problem] ?? problem
}

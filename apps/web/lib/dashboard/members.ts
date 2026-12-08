import { isRecord } from '@/lib/notifications/template'
import { staffModules, type StaffModule } from '@/lib/community/settings'

/** A server member as the dashboard's member picker shows it. */
export type MemberOption = { id: string; name: string; username: string; avatarUrl: string | null; bot: boolean }

export const memberIdPattern = /^\d{17,20}$/
export const memberSearchLimit = 10

/** A pasted ID is looked up directly; anything else searches names. Returns null for an empty or oversized query. */
export function memberQuery(value: unknown): { kind: 'id'; id: string } | { kind: 'name'; text: string } | null {
  if (typeof value !== 'string') return null
  const text = value.trim().replace(/^<@!?(\d{17,20})>$/, '$1').replace(/^@/, '')
  if (!text || text.length > 32) return null
  return memberIdPattern.test(text) ? { kind: 'id', id: text } : { kind: 'name', text }
}

/** The module that lets a Prism Manager (not only Manage Server) search members, or null for admin-only pages. */
export function memberModule(value: unknown): StaffModule | null {
  return typeof value === 'string' && (staffModules as readonly string[]).includes(value) ? value as StaffModule : null
}

function avatar(userId: string, hash: unknown) {
  return typeof hash === 'string' && /^(a_)?[a-f\d]{32}$/i.test(hash) ? `https://cdn.discordapp.com/avatars/${userId}/${hash}.webp?size=64` : null
}

/** Reads one Discord guild member object; unknown shapes are dropped. */
export function memberOption(value: unknown): MemberOption | null {
  if (!isRecord(value) || !isRecord(value.user)) return null
  const { id, username, global_name: globalName, avatar: hash, bot } = value.user
  if (typeof id !== 'string' || !memberIdPattern.test(id) || typeof username !== 'string') return null
  const nick = typeof value.nick === 'string' && value.nick.trim() ? value.nick.trim() : null
  const display = typeof globalName === 'string' && globalName.trim() ? globalName.trim() : null
  return { id, name: (nick ?? display ?? username).slice(0, 100), username: username.slice(0, 40), avatarUrl: avatar(id, hash), bot: bot === true }
}

import { isSnowflake } from '@/types/discord'
import { isRecord } from '@/lib/notifications/template'

export const rolePermissionOptions = [
  ['10', 'View channels'], ['11', 'Send messages'], ['14', 'Embed links'], ['15', 'Attach files'],
  ['16', 'Read message history'], ['20', 'Connect'], ['21', 'Speak'], ['31', 'Use application commands'],
] as const

export type ResourceChange =
  | { kind: 'moderation'; action: 'kick' | 'ban' | 'timeout' | 'unban'; userId: string; minutes: number; reason: string }
  | { kind: 'role-create'; name: string; color: string; permissions: string[] }
  | { kind: 'role-edit'; id: string; name: string; color: string; permissions: string[] | null }
  | { kind: 'role-position'; id: string; position: number }
  | { kind: 'role-member'; id: string; userId: string; grant: boolean }
  | { kind: 'role-delete'; id: string; confirm: string }
  | { kind: 'channel-delete'; id: string; confirm: string }
  | { kind: 'channel-create'; name: string; type: 0 | 2 | 4; parentId: string | null }
  | { kind: 'channel-rename'; id: string; name: string }
  | { kind: 'channel-edit'; id: string; parentId: string | null; slowmode: number | null }
  | { kind: 'channel-position'; id: string; position: number }
  | { kind: 'channel-override'; id: string; roleId: string; bit: string; mode: 'allow' | 'deny' | 'inherit'; previous: 'allow' | 'deny' | 'inherit' }
  | { kind: 'channel-lock'; id: string; locked: boolean }

function name(value: unknown) {
  return typeof value === 'string' && value.trim() && value.trim().length <= 100 && !/[\x00-\x1f\x7f]/.test(value) ? value.trim() : null
}

function integer(value: unknown, limit: number): value is number {
  return typeof value === 'number' && Number.isInteger(value) && value >= 0 && value <= limit
}

export function parseResourceChange(value: unknown): ResourceChange | null {
  if (!isRecord(value)) return null
  const { kind, id, color, position, userId, grant, confirm, parentId, type, slowmode, locked } = value
  const title = name(value.name)
  if (kind === 'moderation') {
    const { action, minutes, reason } = value
    const note = typeof reason === 'string' ? reason.trim() : ''
    if (!isSnowflake(userId) || (action !== 'kick' && action !== 'ban' && action !== 'timeout' && action !== 'unban')
      || !note || note.length > 90 || /[\x00-\x1f\x7f\uD800-\uDFFF]/u.test(note) || encodeURIComponent(note).length > 400 || !integer(minutes, 40_320)
      || (action !== 'timeout' && minutes !== 0)) return null
    return { kind, action, userId, minutes, reason: note }
  }
  if (kind === 'role-create' || kind === 'role-edit') {
    if (!title || typeof color !== 'string' || !/^#[0-9a-f]{6}$/i.test(color)) return null
    const permissions = value.permissions
    if (permissions !== null && (!Array.isArray(permissions) || permissions.length > rolePermissionOptions.length
      || !permissions.every(bit => rolePermissionOptions.some(option => option[0] === bit)))) return null
    if (kind === 'role-create') return Array.isArray(permissions) ? { kind, name: title, color, permissions } : null
    return isSnowflake(id) ? { kind, id, name: title, color, permissions } : null
  }
  if (kind === 'channel-create') return title && (type === 0 || type === 2 || type === 4)
    && (parentId === null || isSnowflake(parentId)) && (type !== 4 || parentId === null) ? { kind, name: title, type, parentId } : null
  if (!isSnowflake(id)) return null
  if (kind === 'role-position' || kind === 'channel-position') return integer(position, 500) ? { kind, id, position } : null
  if (kind === 'role-member') return isSnowflake(userId) && typeof grant === 'boolean' ? { kind, id, userId, grant } : null
  if (kind === 'role-delete' || kind === 'channel-delete') {
    const confirmation = name(confirm)
    return confirmation ? { kind, id, confirm: confirmation } : null
  }
  if (kind === 'channel-rename') return title ? { kind, id, name: title } : null
  if (kind === 'channel-override') {
    const { roleId, bit, mode, previous } = value
    if (!isSnowflake(roleId) || typeof bit !== 'string' || !rolePermissionOptions.some(option => option[0] === bit)
      || (mode !== 'allow' && mode !== 'deny' && mode !== 'inherit')
      || (previous !== 'allow' && previous !== 'deny' && previous !== 'inherit')) return null
    return { kind, id, roleId, bit, mode, previous }
  }
  if (kind === 'channel-lock') return typeof locked === 'boolean' ? { kind, id, locked } : null
  if (kind === 'channel-edit') return (parentId === null || isSnowflake(parentId)) && (slowmode === null || integer(slowmode, 21_600))
    ? { kind, id, parentId, slowmode } : null
  return null
}

import { isSnowflake } from '../../types/discord'

export const caseTypes = ['warn', 'timeout', 'timeout_removed', 'kick', 'ban'] as const
export type CaseType = typeof caseTypes[number]
export type CaseFilters = { type: CaseType | null; targetId: string | null; actorId: string | null; page: number; pageSize: number }

export const casePageSize = 20
export const maxCasePage = 500

export function parseCaseFilters(params: URLSearchParams): CaseFilters | null {
  const single = (key: string) => {
    const values = params.getAll(key)
    return values.length > 1 ? undefined : values[0] || null
  }
  const type = single('type')
  const targetId = single('member')
  const actorId = single('moderator')
  const page = single('page')
  if (type === undefined || targetId === undefined || actorId === undefined || page === undefined) return null
  if (type !== null && !caseTypes.includes(type as CaseType)) return null
  if ((targetId !== null && !isSnowflake(targetId)) || (actorId !== null && !isSnowflake(actorId))) return null
  const pageNumber = page === null ? 1 : /^[1-9][0-9]{0,3}$/.test(page) ? Number(page) : 0
  if (pageNumber < 1 || pageNumber > maxCasePage) return null
  return { type: type as CaseType | null, targetId, actorId, page: pageNumber, pageSize: casePageSize }
}

export type WarnChange = { userId: string; reason: string; notify: boolean }

export function cleanReason(value: unknown, limit = 300) {
  if (typeof value !== 'string') return null
  const reason = value.trim()
  return reason && reason.length <= limit && !/[\x00-\x1f\x7f\uD800-\uDFFF]/u.test(reason) ? reason : null
}

export function parseWarnChange(value: unknown): WarnChange | null {
  if (value === null || typeof value !== 'object' || Array.isArray(value)) return null
  const { userId, reason, notify } = value as Record<string, unknown>
  const note = cleanReason(reason)
  if (!isSnowflake(userId) || !note || typeof notify !== 'boolean' || Object.keys(value).length !== 3) return null
  return { userId, reason: note, notify }
}

export function caseTypeFor(action: 'kick' | 'ban' | 'timeout', minutes: number): CaseType {
  return action === 'timeout' && minutes === 0 ? 'timeout_removed' : action
}

export const caseLabels: Record<CaseType, string> = {
  warn: 'Warning', timeout: 'Timeout', timeout_removed: 'Timeout removed', kick: 'Kick', ban: 'Ban',
}

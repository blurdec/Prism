import { permissionBits as p } from '@/lib/discord/permissions'
import { isSnowflake } from '@/types/discord'

// The control panel Prism posts in a Chamber's own text chat: buttons for the owner to manage the room.

export const chamberPanelPrefix = 'prism:chamber:'
const buttonActions = ['rename', 'limit', 'lock', 'unlock', 'hide', 'show', 'claim'] as const
export type ChamberAction = typeof buttonActions[number] | 'kick' | 'transfer' | 'rename-submit' | 'limit-submit'
const actions: readonly ChamberAction[] = [...buttonActions, 'kick', 'transfer', 'rename-submit', 'limit-submit']

export function parseChamberAction(customId: string): ChamberAction | null {
  if (!customId.startsWith(chamberPanelPrefix)) return null
  const action = customId.slice(chamberPanelPrefix.length)
  return (actions as readonly string[]).includes(action) ? action as ChamberAction : null
}

const id = (action: ChamberAction) => chamberPanelPrefix + action
const button = (action: ChamberAction, label: string, emoji: string, style = 2) =>
  ({ type: 2, style, label, emoji: { name: emoji }, custom_id: id(action) })

/** Components V2 message: send with flags 32768. */
export function chamberPanelPayload(ownerId: string) {
  return {
    flags: 1 << 15,
    allowed_mentions: { users: [ownerId] },
    components: [{ type: 17, accent_color: 0xa5a1ff, components: [
      { type: 10, content: `## 🎛️ แผงควบคุมห้อง\n<@${ownerId}> เปิดห้องนี้ เจ้าของคนปัจจุบันใช้ปุ่มด้านล่างเพื่อจัดการห้อง\n-# Chamber controls · only the owner can use them. If the owner leaves, anyone in the room can press Claim.` },
      { type: 14, divider: true, spacing: 1 },
      { type: 1, components: [button('rename', 'ตั้งชื่อ', '✏️'), button('limit', 'จำกัดคน', '👥'), button('claim', 'รับเป็นเจ้าของ', '👑')] },
      { type: 1, components: [button('lock', 'ล็อก', '🔒'), button('unlock', 'ปลดล็อก', '🔓'), button('hide', 'ซ่อน', '🙈'), button('show', 'แสดง', '👁️')] },
      { type: 1, components: [{ type: 5, custom_id: id('kick'), placeholder: '🚫 เตะและบล็อกคนออกจากห้อง', min_values: 1, max_values: 1 }] },
      { type: 1, components: [{ type: 5, custom_id: id('transfer'), placeholder: '🔁 โอนห้องให้คนอื่น', min_values: 1, max_values: 1 }] },
    ] }],
  }
}

export function chamberModal(action: 'rename' | 'limit') {
  const rename = action === 'rename'
  return {
    custom_id: id(rename ? 'rename-submit' : 'limit-submit'),
    title: rename ? 'ตั้งชื่อห้อง' : 'จำกัดจำนวนคน',
    components: [{ type: 18, label: rename ? 'ชื่อห้องใหม่' : 'จำนวนคน (0 = ไม่จำกัด, สูงสุด 99)', component: {
      type: 4, custom_id: 'value', style: 1, required: true, min_length: 1, max_length: rename ? 40 : 2,
    } }],
  }
}

/** Reads the value of the modal's single text box, from either the label (type 18) or the old action-row layout. */
export function chamberModalValue(data: unknown): string {
  const rows = typeof data === 'object' && data !== null ? (data as { components?: unknown }).components : null
  if (!Array.isArray(rows)) return ''
  for (const row of rows) {
    if (typeof row !== 'object' || row === null) continue
    const inner = [(row as { component?: unknown }).component, ...((row as { components?: unknown }).components as unknown[] ?? [])]
    for (const item of inner) {
      if (typeof item === 'object' && item !== null && (item as { custom_id?: unknown }).custom_id === 'value') {
        const value = (item as { value?: unknown }).value
        return typeof value === 'string' ? value.trim() : ''
      }
    }
  }
  return ''
}

export function selectedUser(data: unknown): string | null {
  const values = typeof data === 'object' && data !== null ? (data as { values?: unknown }).values : null
  return Array.isArray(values) && values.length === 1 && isSnowflake(values[0]) ? values[0] : null
}

type Overwrite = { id: string; type: number; allow: string; deny: string }

function readOverwrites(value: unknown): Overwrite[] {
  if (!Array.isArray(value)) return []
  return value.flatMap(item => typeof item === 'object' && item !== null && isSnowflake((item as Overwrite).id)
    && (((item as Overwrite).type === 0) || (item as Overwrite).type === 1)
    && /^\d+$/.test(String((item as Overwrite).allow)) && /^\d+$/.test(String((item as Overwrite).deny))
    ? [{ id: (item as Overwrite).id, type: (item as Overwrite).type, allow: String((item as Overwrite).allow), deny: String((item as Overwrite).deny) }] : [])
}

export function matchesChamberOverwrites(value: unknown, desired: Overwrite[]) {
  if (!Array.isArray(value) || value.length !== desired.length) return false
  const actual = readOverwrites(value)
  return desired.every(expected => actual.some(item => item.id === expected.id && item.type === expected.type
    && item.allow === expected.allow && item.deny === expected.deny))
}

function setBits(list: Overwrite[], target: { id: string; type: number }, allow: bigint, deny: bigint, clear = 0n) {
  const current = list.find(item => item.id === target.id) ?? { ...target, allow: '0', deny: '0' }
  const next = {
    ...current,
    allow: ((BigInt(current.allow) & ~deny & ~clear) | allow).toString(),
    deny: ((BigInt(current.deny) & ~allow & ~clear) | deny).toString(),
  }
  const rest = list.filter(item => item.id !== target.id)
  return next.allow === '0' && next.deny === '0' ? rest : [...rest, next]
}

export type OverwriteChange =
  | { kind: 'lock' | 'unlock' | 'hide' | 'show' }
  | { kind: 'block'; userId: string }
  | { kind: 'owner'; from: string; to: string }

/**
 * Applies one panel change to the channel's current overwrites. The owner and Prism always keep
 * View Channel and Connect, so a locked or hidden room never shuts them out.
 */
export function changeOverwrites(current: unknown, guildId: string, ownerId: string, botId: string, change: OverwriteChange) {
  let list = readOverwrites(current)
  const everyone = { id: guildId, type: 0 }
  if (change.kind === 'lock') list = setBits(list, everyone, 0n, p.CONNECT)
  if (change.kind === 'unlock') list = setBits(list, everyone, 0n, 0n, p.CONNECT)
  if (change.kind === 'hide') list = setBits(list, everyone, 0n, p.VIEW_CHANNEL)
  if (change.kind === 'show') list = setBits(list, everyone, 0n, 0n, p.VIEW_CHANNEL)
  if (change.kind === 'block') list = setBits(list, { id: change.userId, type: 1 }, 0n, p.CONNECT)
  let owner = ownerId
  if (change.kind === 'owner') {
    list = setBits(list, { id: change.from, type: 1 }, 0n, 0n, p.CONNECT | p.VIEW_CHANNEL)
    owner = change.to
  }
  list = setBits(list, { id: owner, type: 1 }, p.CONNECT | p.VIEW_CHANNEL, 0n)
  list = setBits(list, { id: botId, type: 1 }, p.CONNECT | p.VIEW_CHANNEL | p.MOVE_MEMBERS | p.MANAGE_CHANNELS, 0n)
  return list
}

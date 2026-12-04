import { isRecord } from '@/lib/notifications/template'
import { isSnowflake } from '@/types/discord'
import { reactionReference } from './reaction-roles'

export const autoReactLimit = 20
export type AutoReactRule = { channelId: string; key: string }
export type AutoReactChange = { channelId: string; reaction: ReturnType<typeof reactionReference> }

export function parseAutoReactChange(value: unknown): AutoReactChange | null {
  if (!isRecord(value) || Object.keys(value).length !== 2 || !isSnowflake(value.channelId)
    || !/^[1-9][0-9]{16,19}$/.test(value.channelId)) return null
  const { channelId, reaction } = value
  if (reaction === null) return { channelId, reaction: null }
  const reference = typeof reaction === 'string' ? reactionReference(reaction) : null
  return reference ? { channelId, reaction: reference } : null
}

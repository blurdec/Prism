import type { Autoresponder } from './settings'

// The automation builder's "Test a message" box. Same rules as the Member Worker's matchTrigger
// (apps/voice-worker/src/member-relay.ts): case-insensitive, surrounding spaces ignored, channel list (or its
// parent for threads) when set, and the first matching rule in list order wins.
export function simulateAutoresponders(rules: readonly Autoresponder[], content: string, channelId: string | null) {
  const text = content.trim().toLowerCase()
  if (!text) return null
  const index = rules.findIndex(rule => {
    if (!rule.trigger.trim()) return false
    if (rule.channelIds.length && (!channelId || !rule.channelIds.includes(channelId))) return false
    const trigger = rule.trigger.trim().toLowerCase()
    return rule.match === 'exact' ? text === trigger : rule.match === 'starts' ? text.startsWith(trigger) : text.includes(trigger)
  })
  if (index < 0) return null
  // Later rules that would also match are shadowed: only the first one runs.
  const shadowed = rules.slice(index + 1).flatMap((rule, offset) => {
    const trigger = rule.trigger.trim().toLowerCase()
    const hit = trigger && (!rule.channelIds.length || (channelId && rule.channelIds.includes(channelId)))
      && (rule.match === 'exact' ? text === trigger : rule.match === 'starts' ? text.startsWith(trigger) : text.includes(trigger))
    return hit ? [index + 1 + offset] : []
  })
  return { index, rule: rules[index]!, shadowed }
}

export function moveItem<T>(list: readonly T[], from: number, to: number): T[] {
  if (to < 0 || to >= list.length || from === to) return [...list]
  const next = [...list]
  const [item] = next.splice(from, 1)
  next.splice(to, 0, item!)
  return next
}

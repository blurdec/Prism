import type { LevelSettings } from './settings'

// Light: total XP needed to reach a level. Level n costs 5n² + 50n + 100 more XP than level n-1.
export function xpForLevel(level: number) {
  let total = 0
  for (let n = 0; n < level; n++) total += 5 * n * n + 50 * n + 100
  return total
}

export const maxLevel = 500

export function levelFromXp(xp: number) {
  let level = 0
  while (level < maxLevel && xp >= xpForLevel(level + 1)) level++
  return level
}

export function rollXp(settings: Pick<LevelSettings, 'minXp' | 'maxXp'>, random = Math.random) {
  return settings.minXp + Math.floor(random() * (settings.maxXp - settings.minXp + 1))
}

export function earnsXp(settings: LevelSettings, channelId: string, parentId: string | null, roles: readonly string[]) {
  return settings.enabled && canEarnLightAt(settings, channelId, parentId, roles)
}

export function canEarnLightAt(settings: Pick<LevelSettings, 'ignoredChannelIds' | 'ignoredRoleIds'>,
  channelId: string, parentId: string | null, roles: readonly string[]) {
  return !settings.ignoredChannelIds.includes(channelId)
    && !(parentId && settings.ignoredChannelIds.includes(parentId))
    && !roles.some(role => settings.ignoredRoleIds.includes(role))
}

// Roles to add and remove after reaching `level`. With keepRewards off, only the highest earned reward stays.
export function rewardChanges(settings: Pick<LevelSettings, 'rewards' | 'keepRewards'>, level: number, held: readonly string[]) {
  const earned = settings.rewards.filter(reward => reward.level <= level)
  const keep = settings.keepRewards ? earned : earned.slice(-1)
  const add = keep.map(reward => reward.roleId).filter(id => !held.includes(id))
  const remove = settings.keepRewards ? [] : settings.rewards.map(reward => reward.roleId)
    .filter(id => held.includes(id) && !keep.some(reward => reward.roleId === id))
  return { add, remove }
}

export function progress(xp: number) {
  const level = levelFromXp(xp)
  const floor = xpForLevel(level)
  const next = xpForLevel(level + 1)
  return { level, current: xp - floor, needed: next - floor }
}

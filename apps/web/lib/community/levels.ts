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

// ---------- /rank and /levels replies (Thai by default, English for en) ----------

type LevelLocale = 'th' | 'en'
const levelCopies = {
  off: ['ระบบ Light (เลเวล) ปิดอยู่ในเซิร์ฟเวอร์นี้', 'Light levels are turned off in this server.'],
  failed: ['Prism โหลดเลเวลไม่สำเร็จ ลองใหม่อีกครั้ง', 'Prism could not load levels right now.'],
  none: ['คุณยังไม่มี Light เริ่มคุยหรือเข้าห้องเสียงที่เปิด Light เพื่อสะสม', 'You haven’t earned any Light yet. Participate where Light is enabled to start.'],
  empty: ['ยังไม่มีใครได้ Light ในเซิร์ฟเวอร์นี้', 'Nobody has earned Light in this server yet.'],
} as const

export function levelCopy(locale: LevelLocale, key: keyof typeof levelCopies) {
  return levelCopies[key][locale === 'th' ? 0 : 1]
}

const number = (value: number) => value.toLocaleString('en')

export function rankText(locale: LevelLocale, rank: { xp: number; level: number; rank: number; members: number } | null) {
  if (!rank) return levelCopy(locale, 'none')
  const next = progress(rank.xp)
  return locale === 'th'
    ? `**เลเวล ${rank.level}** · ${number(rank.xp)} Light · อันดับ #${rank.rank} จาก ${rank.members}\nอีก ${number(next.needed - next.current)} Light ถึงเลเวล ${next.level + 1} (${number(next.current)} / ${number(next.needed)})`
    : `**Level ${rank.level}** · ${number(rank.xp)} Light · rank #${rank.rank} of ${rank.members}\n${number(next.current)} / ${number(next.needed)} Light to level ${next.level + 1}`
}

export function levelsText(locale: LevelLocale, top: { userId: string; level: number; xp: number }[],
  mine: { xp: number; level: number; rank: number; members: number } | null) {
  if (!top.length) return levelCopy(locale, 'empty')
  const lines = top.map((row, index) => `${index + 1}. <@${row.userId}> · ${locale === 'th' ? 'เลเวล' : 'Level'} ${row.level} · ${number(row.xp)} Light`)
  const footer = mine
    ? (locale === 'th' ? `อันดับของคุณ: #${mine.rank} จาก ${mine.members}` : `Your rank: #${mine.rank} of ${mine.members}`)
    : levelCopy(locale, 'none')
  return `**${locale === 'th' ? 'อันดับ Light' : 'Light leaderboard'}**\n${lines.join('\n')}\n\n${footer}`
}

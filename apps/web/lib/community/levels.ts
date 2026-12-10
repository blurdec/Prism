import type { LevelCard, LevelSettings } from './settings'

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

// ---------- Level-up message ----------

const spectrumSquares = ['🟥', '🟧', '🟨', '🟩', '🟦', '🟪']

/** Ten squares that fill in Prism's spectrum colours, red to violet, as the member nears the next level. */
export function spectrumBar(xp: number, level: number) {
  const from = xpForLevel(level), to = xpForLevel(level + 1)
  const filled = to > from ? Math.max(0, Math.min(10, Math.floor(((xp - from) / (to - from)) * 10))) : 10
  return Array.from({ length: 10 }, (_, i) => i < filled ? spectrumSquares[Math.floor(i * spectrumSquares.length / 10)] : '⬛').join('')
}

export type LevelUp = { userId: string; name: string; level: number; xp: number; server: string; avatar: string | null; rewardRoleIds: string[] }

export function fillLevelText(text: string, event: LevelUp) {
  return text.replaceAll('{member}', `<@${event.userId}>`).replaceAll('{name}', event.name).replaceAll('{level}', String(event.level))
    .replaceAll('{server}', event.server).replaceAll('{xp}', String(event.xp))
}

/** The Discord message for a level-up. Components V2 for the card; one line of text otherwise. */
/** The Discord message for a level-up. `picture` is the signed link of the generated picture, used by the picture style. */
export function levelUpPayload(card: LevelCard, event: LevelUp, picture: string | null = null) {
  const mentions = { users: [event.userId], roles: [] as string[] }
  const message = fillLevelText(card.message, event)
  if (card.style === 'text') return { content: message.slice(0, 2000), allowed_mentions: mentions }
  // The picture already shows the avatar and progress, so the text above it stays short.
  const pictured = card.style === 'image' && picture !== null
  const title = fillLevelText(card.title, event)
  const next = xpForLevel(event.level + 1)
  const lines = [
    title ? `## ${title}` : '',
    message,
    !pictured && card.showProgress && event.level < maxLevel ? `${spectrumBar(event.xp, event.level)}\n-# ${event.xp.toLocaleString('en')} / ${next.toLocaleString('en')} XP ถึงเลเวล ${event.level + 1}` : '',
    event.rewardRoleIds.length ? `🎁 ได้รับยศ ${event.rewardRoleIds.map(id => `<@&${id}>`).join(' ')}` : '',
  ].filter(Boolean).join('\n').slice(0, 3800)
  const text = { type: 10, content: lines }
  return {
    flags: 1 << 15,
    allowed_mentions: mentions,
    components: [{ type: 17, accent_color: Number.parseInt(card.color.slice(1), 16), components: [
      !pictured && card.showAvatar && event.avatar ? { type: 9, components: [text], accessory: { type: 11, media: { url: event.avatar } } } : text,
      ...(pictured ? [{ type: 12, items: [{ media: { url: picture }, description: `${event.name} เลเวล ${event.level}` }] }]
        : card.image ? [{ type: 12, items: [{ media: { url: card.image } }] }] : []),
      { type: 10, content: `-# ✦ Light · ${event.server.replace(/[*_`~|>]/g, '')}` },
    ] }],
  }
}

/** Discord's CDN link for a member's server or global avatar, or the default one. */
export function avatarUrl(guildId: string, member: unknown) {
  const record = typeof member === 'object' && member !== null ? member as { avatar?: unknown; user?: { id?: unknown; avatar?: unknown } } : null
  const id = typeof record?.user?.id === 'string' ? record.user.id : null
  if (!id) return null
  if (typeof record?.avatar === 'string' && /^(a_)?[0-9a-f]{32}$/.test(record.avatar)) return `https://cdn.discordapp.com/guilds/${guildId}/users/${id}/avatars/${record.avatar}.png?size=128`
  if (typeof record?.user?.avatar === 'string' && /^(a_)?[0-9a-f]{32}$/.test(record.user.avatar)) return `https://cdn.discordapp.com/avatars/${id}/${record.user.avatar}.png?size=128`
  return `https://cdn.discordapp.com/embed/avatars/${Number((BigInt(id) >> 22n) % 6n)}.png`
}

export function memberName(member: unknown) {
  const record = typeof member === 'object' && member !== null ? member as { nick?: unknown; user?: { global_name?: unknown; username?: unknown } } : null
  return [record?.nick, record?.user?.global_name, record?.user?.username].find((value): value is string => typeof value === 'string' && value.length > 0) ?? 'Member'
}

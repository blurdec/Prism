import { isRecord } from './settings'
import { isSnowflake } from '../../types/discord'
// Spectrum and server goals: the pure parts (no database), shared by commands, the dashboard and the scheduler.
//
// Spectrum turns a member's last 30 days into a mix of six kinds of activity and blends their colours into one
// "Prism colour". Points even out the units: one XP-earning message, half a voice or focus minute, or a few points
// for a song request, a game or a card draw.

export const spectrumKinds = ['chat', 'voice', 'music', 'game', 'card', 'focus'] as const
export type SpectrumKind = typeof spectrumKinds[number]
export type SpectrumTotals = Record<SpectrumKind, number>

export const spectrumInfo: Record<SpectrumKind, { color: number; square: string; th: string; en: string; unitTh: string; unitEn: string; points: number }> = {
  chat: { color: 0x5b9cf6, square: '🟦', th: 'สายคุย', en: 'Chatter', unitTh: 'ข้อความ', unitEn: 'messages', points: 1 },
  voice: { color: 0x3fbf7f, square: '🟩', th: 'สายห้องเสียง', en: 'Voice regular', unitTh: 'นาทีในห้องเสียง', unitEn: 'voice minutes', points: 0.5 },
  music: { color: 0xa070f0, square: '🟪', th: 'สายเพลง', en: 'Music lover', unitTh: 'เพลงที่ขอ', unitEn: 'song requests', points: 3 },
  game: { color: 0xf59a3c, square: '🟧', th: 'สายเกม', en: 'Gamer', unitTh: 'ตาที่เล่น', unitEn: 'games played', points: 2 },
  card: { color: 0xe8565f, square: '🟥', th: 'สายสะสม', en: 'Collector', unitTh: 'การ์ดที่สุ่ม', unitEn: 'card draws', points: 3 },
  focus: { color: 0xf2c94c, square: '🟨', th: 'สายโฟกัส', en: 'Focused', unitTh: 'นาทีโฟกัส', unitEn: 'focus minutes', points: 0.5 },
}

export const emptyTotals = (): SpectrumTotals => ({ chat: 0, voice: 0, music: 0, game: 0, card: 0, focus: 0 })

export type Spectrum = {
  points: number
  shares: { kind: SpectrumKind; share: number }[]
  dominant: SpectrumKind | null
  color: number
  bar: string
}

/** Splits `slots` between the shares by largest remainder, so the bar always has exactly `slots` squares. */
function apportion(values: number[], slots: number) {
  const total = values.reduce((sum, value) => sum + value, 0)
  if (!total) return values.map(() => 0)
  const exact = values.map(value => value / total * slots)
  const whole = exact.map(Math.floor)
  let left = slots - whole.reduce((sum, value) => sum + value, 0)
  const order = exact.map((value, index) => ({ index, rest: value - Math.floor(value) })).sort((a, b) => b.rest - a.rest)
  for (const { index } of order) {
    if (left-- <= 0) break
    whole[index]!++
  }
  return whole
}

export function spectrum(totals: SpectrumTotals): Spectrum {
  const points = spectrumKinds.map(kind => Math.max(0, totals[kind]) * spectrumInfo[kind].points)
  const sum = points.reduce((total, value) => total + value, 0)
  if (sum <= 0) return { points: 0, shares: [], dominant: null, color: 0x8c9bff, bar: '⬛'.repeat(10) }
  const shares = spectrumKinds.map((kind, index) => ({ kind, share: points[index]! / sum }))
    .filter(item => item.share > 0).sort((a, b) => b.share - a.share)
  // The Prism colour: every kind's colour mixed in proportion to its share.
  let red = 0, green = 0, blue = 0
  for (const { kind, share } of shares) {
    const color = spectrumInfo[kind].color
    red += (color >> 16 & 255) * share
    green += (color >> 8 & 255) * share
    blue += (color & 255) * share
  }
  const slots = apportion(shares.map(item => item.share), 10)
  const bar = shares.map((item, index) => spectrumInfo[item.kind].square.repeat(slots[index]!)).join('')
  return { points: Math.round(sum), shares, dominant: shares[0]!.kind, color: Math.round(red) << 16 | Math.round(green) << 8 | Math.round(blue), bar }
}

/** The /spectrum reply. */
export function spectrumEmbed(name: string, totals: SpectrumTotals, locale: 'th' | 'en') {
  const t = (th: string, en: string) => locale === 'th' ? th : en
  const result = spectrum(totals)
  const title = t(`สเปกตรัมของ ${name}`, `${name}’s spectrum`).slice(0, 256)
  if (!result.dominant) {
    return { title, color: result.color, description: t('ยังไม่มีกิจกรรมใน 30 วันล่าสุด ลองคุย เข้าห้องเสียง ขอเพลง หรือเล่นเกมดูนะ', 'No activity in the last 30 days yet. Chat, join voice, request songs or play a game.') }
  }
  const info = spectrumInfo[result.dominant]
  const lines = result.shares.map(({ kind, share }) => {
    const item = spectrumInfo[kind]
    return `${item.square} **${t(item.th, item.en)}** ${Math.round(share * 100)}% · ${Math.round(totals[kind]).toLocaleString('en-US')} ${t(item.unitTh, item.unitEn)}`
  })
  return {
    title, color: result.color,
    description: [result.bar, '', `${t('สไตล์หลัก', 'Main style')}: ${info.square} **${t(info.th, info.en)}**`, `${t('สีปริซึม', 'Prism colour')}: \`#${result.color.toString(16).padStart(6, '0')}\``, '', ...lines].join('\n'),
    footer: { text: t('จาก 30 วันล่าสุด · สีของคุณคือทุกกิจกรรมผสมกัน', 'Last 30 days · your colour is every activity blended together') },
  }
}

// ---------- Server goals ----------

export const goalMetrics = ['message', 'voice', 'music', 'focus', 'game'] as const
export type GoalMetric = typeof goalMetrics[number]
export const goalMetricInfo: Record<GoalMetric, { th: string; en: string }> = {
  message: { th: 'ข้อความที่ได้ XP', en: 'XP-earning messages' },
  voice: { th: 'นาทีในห้องเสียง', en: 'voice minutes' },
  music: { th: 'เพลงที่ขอ', en: 'song requests' },
  focus: { th: 'นาทีโฟกัส', en: 'focus minutes' },
  game: { th: 'ตาที่เล่นเกม', en: 'games played' },
}

/** Monday 00:00 in Bangkok (UTC+7, no daylight saving) that starts the week containing `now`. */
export function weekStart(now: Date) {
  const shifted = new Date(now.getTime() + 7 * 3_600_000)
  const day = (shifted.getUTCDay() + 6) % 7
  const monday = Date.UTC(shifted.getUTCFullYear(), shifted.getUTCMonth(), shifted.getUTCDate() - day)
  return new Date(monday - 7 * 3_600_000)
}

export function progressBar(progress: number, target: number, width = 16) {
  const filled = Math.min(width, Math.floor(Math.min(progress, target) / target * width))
  return '▰'.repeat(filled) + '▱'.repeat(width - filled)
}

export type GoalView = {
  title: string; metric: GoalMetric; target: number; progress: number; periodEnd: Date; completed: boolean
  rewardShards: number; rewardRoleId: string | null; contributors: number
}

/** The goal's message in its channel: one embed, edited as the server makes progress. */
export function goalEmbed(goal: GoalView) {
  const metric = goalMetricInfo[goal.metric]
  const percent = Math.min(100, Math.floor(goal.progress / goal.target * 100))
  const end = Math.floor(goal.periodEnd.getTime() / 1000)
  const rewards = [goal.rewardShards ? `${goal.rewardShards.toLocaleString('en-US')} Shards` : null, goal.rewardRoleId ? `<@&${goal.rewardRoleId}>` : null].filter(Boolean)
  return {
    title: `${goal.completed ? '🎉' : '🎯'} ${goal.title}`.slice(0, 256),
    color: goal.completed ? 0x3fbf7f : 0x8c9bff,
    description: [
      goal.completed ? '**ทำสำเร็จแล้ว! ขอบคุณทุกคนที่ช่วยกัน**' : `ช่วยกันทั้งเซิร์ฟเวอร์ให้ครบ **${goal.target.toLocaleString('en-US')} ${metric.th}**`,
      '',
      `${progressBar(goal.progress, goal.target)}  **${percent}%**`,
      `${Math.min(goal.progress, goal.target).toLocaleString('en-US')} / ${goal.target.toLocaleString('en-US')} ${metric.th} · ${goal.contributors.toLocaleString('en-US')} คนช่วยแล้ว`,
      '',
      rewards.length ? `🎁 รางวัลสำหรับทุกคนที่ช่วย: ${rewards.join(' + ')}` : null,
      goal.completed ? null : `⏳ หมดเวลา <t:${end}:R>`,
    ].filter(line => line !== null).join('\n'),
    footer: { text: `Server goal · ${metric.en}` },
  }
}

// ---------- Focus ----------

const hours = (minutes: number) => minutes >= 60 ? `${Math.floor(minutes / 60)} ชม. ${minutes % 60} นาที` : `${minutes} นาที`

export function focusStatsEmbed(stats: { today: number; week: number; total: number; top: { userId: string; minutes: number }[] }) {
  const medals = ['🥇', '🥈', '🥉']
  const board = stats.top.length
    ? stats.top.map((row, index) => `${medals[index] ?? `${index + 1}.`} <@${row.userId}> · ${hours(row.minutes)}`).join('\n')
    : 'ยังไม่มีใครโฟกัสสัปดาห์นี้ เริ่มคนแรกด้วย /focus start'
  return {
    title: '🟨 เวลาโฟกัส', color: 0xf2c94c,
    description: [`วันนี้ **${hours(stats.today)}** · สัปดาห์นี้ **${hours(stats.week)}** · ทั้งหมด **${hours(stats.total)}**`, '', '**คนขยันประจำสัปดาห์**', board].join('\n'),
    footer: { text: 'นับเฉพาะเวลาที่อยู่ในห้องเสียงตอนช่วงโฟกัส · สัปดาห์เริ่มวันจันทร์' },
  }
}

// ---------- Pure helpers shared by the server modules (kept here so they can be tested) ----------

export type GoalInput = { title: string; metric: GoalMetric; target: number; channelId: string; rewardShards: number; rewardRoleId: string | null; repeatWeekly: boolean; days: number }
/** The dashboard form. A repeating goal runs Monday to Monday (Bangkok); a one-off runs 1–30 days from today. */
export function parseGoalInput(value: unknown): GoalInput | null {
  if (!isRecord(value)) return null
  const { title, metric, target, channelId, rewardShards, rewardRoleId, repeatWeekly, days } = value
  if (typeof title !== 'string' || !title.trim() || title.trim().length > 80) return null
  if (typeof metric !== 'string' || !goalMetrics.some(item => item === metric)) return null
  if (typeof target !== 'number' || !Number.isInteger(target) || target < 1 || target > 1_000_000) return null
  if (!isSnowflake(channelId) || (rewardRoleId !== null && !isSnowflake(rewardRoleId))) return null
  if (typeof rewardShards !== 'number' || !Number.isInteger(rewardShards) || rewardShards < 0 || rewardShards > 100_000) return null
  if (typeof repeatWeekly !== 'boolean' || typeof days !== 'number' || !Number.isInteger(days) || days < 1 || days > 30) return null
  return { title: title.trim(), metric: metric as GoalMetric, target, channelId, rewardShards, rewardRoleId, repeatWeekly, days }
}

/** Start and end of a goal's period. One-off goals start at today's Bangkok midnight. */
export function goalPeriod(input: Pick<GoalInput, 'repeatWeekly' | 'days'>, now = new Date()) {
  if (input.repeatWeekly) {
    const start = weekStart(now)
    return { start, end: new Date(start.getTime() + 7 * 86_400_000) }
  }
  const shifted = new Date(now.getTime() + 7 * 3_600_000)
  const start = new Date(Date.UTC(shifted.getUTCFullYear(), shifted.getUTCMonth(), shifted.getUTCDate()) - 7 * 3_600_000)
  return { start, end: new Date(start.getTime() + input.days * 86_400_000) }
}

export function spectrumChanges(roles: Partial<Record<SpectrumKind, string>>, current: Map<string, SpectrumKind | null>, previous: Map<string, string>) {
  const changes: { userId: string; kind: SpectrumKind | null; add: string[]; remove: string[] }[] = []
  for (const [userId, kind] of current) {
    const before = previous.get(userId) as SpectrumKind | undefined
    if ((before ?? null) === kind) continue
    const add = kind && roles[kind] ? [roles[kind]!] : []
    const remove = before && roles[before] && roles[before] !== add[0] ? [roles[before]!] : []
    changes.push({ userId, kind, add, remove })
  }
  return changes
}


// ---------- /stats ----------

/** The /stats card: server ranks, messages and voice hours over 1, 7 and 30 days. */
export function statsEmbed(name: string, stats: { messages: number[]; voiceMinutes: number[]; messageRank: number | null; voiceRank: number | null }, locale: 'th' | 'en') {
  const t = (th: string, en: string) => locale === 'th' ? th : en
  const days = ['1d', '7d', '30d']
  const hours = (minutes: number) => (minutes / 60).toFixed(2)
  const rank = (value: number | null) => value === null ? '—' : `#${value}`
  return {
    title: t(`สถิติของ ${name}`, `${name}’s stats`).slice(0, 256),
    color: 0x8c9bff,
    fields: [
      { name: t('🏆 อันดับในเซิร์ฟเวอร์', '🏆 Server ranks'), value: `${t('ข้อความ', 'Message')} \`${rank(stats.messageRank)}\`\n${t('ห้องเสียง', 'Voice')} \`${rank(stats.voiceRank)}\``, inline: true },
      { name: t('# ข้อความ', '# Messages'), value: days.map((day, i) => `**${day}** \`${(stats.messages[i] ?? 0).toLocaleString('en-US')}\` ${t('ข้อความ', 'messages')}`).join('\n'), inline: true },
      { name: t('🔊 ห้องเสียง', '🔊 Voice activity'), value: days.map((day, i) => `**${day}** \`${hours(stats.voiceMinutes[i] ?? 0)}\` ${t('ชม.', 'hours')}`).join('\n'), inline: true },
    ],
    footer: { text: t('ย้อนหลัง 30 วัน · เวลาไทย · นับข้อความที่ได้ XP และนาทีในห้องเสียง', 'Last 30 days · Bangkok time · counts XP-earning messages and voice minutes') },
  }
}

const record = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value)
/** Why a Spectrum form was refused, for the dashboard message. */
export function spectrumProblem(value: unknown): string {
  const roles = record(value) && record(value.roles) ? Object.values(value.roles as object).filter(id => id) : []
  if (new Set(roles).size !== roles.length) return 'Give each colour a different role. One role can’t be two colours.'
  if (record(value) && value.enabled === true && !roles.length) return 'Choose at least one colour role, or turn off Give colour roles.'
  return 'Choose roles from the list for the colours you use.'
}

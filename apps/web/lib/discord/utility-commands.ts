// Everyday commands that work in every server without any setup: /avatar, /userinfo, /serverinfo, /poll, /roll, /choose.
// They are global commands (lib/discord/global-commands.ts) and need no database. All but /serverinfo answer from the
// interaction itself; /serverinfo reads the server from Discord (see app/api/discord/interactions/route.ts).
import { randomInt } from 'node:crypto'
import type { Locale } from '../i18n'
import type { MessageEmbed } from '../../types/discord'

export const utilityCommandNames = ['avatar', 'userinfo', 'serverinfo', 'poll', 'roll', 'choose'] as const
const COLOR = 0x8c9bff
const CDN = 'https://cdn.discordapp.com'

type Data = Record<string, unknown>
const record = (value: unknown): Data | null => value && typeof value === 'object' && !Array.isArray(value) ? value as Data : null
const snowflake = (value: unknown): value is string => typeof value === 'string' && /^\d{17,20}$/.test(value)
const clean = (value: string) => value.replace(/[*_~`|>@#]/g, '').trim()

function options(payload: Data): Record<string, unknown> {
  const list = record(payload.data)?.options
  const out: Record<string, unknown> = {}
  if (Array.isArray(list)) for (const item of list) {
    const option = record(item)
    if (option && typeof option.name === 'string') out[option.name] = option.value
  }
  return out
}

/** Discord's creation time hidden in every id. */
export function snowflakeTime(id: string) {
  return Number((BigInt(id) >> 22n) + 1420070400000n)
}

type Target = { id: string; name: string; avatar: string | null; serverAvatar: string | null; bot: boolean; joinedAt: string | null; roles: string[] }

/** The member picked in the `user` option, or the member who ran the command. */
function target(payload: Data): Target | null {
  const picked = options(payload).user
  const resolved = record(record(payload.data)?.resolved)
  const self = record(payload.member)
  const id = snowflake(picked) ? picked : record(self?.user)?.id
  if (!snowflake(id)) return null
  const user = snowflake(picked) ? record(record(resolved?.users)?.[picked]) : record(self?.user)
  const member = snowflake(picked) ? record(record(resolved?.members)?.[picked]) : self
  if (!user) return null
  const name = [member?.nick, user.global_name, user.username].find((item): item is string => typeof item === 'string' && item.length > 0) ?? 'member'
  return {
    id, name: clean(name) || 'member',
    avatar: typeof user.avatar === 'string' ? user.avatar : null,
    serverAvatar: typeof member?.avatar === 'string' ? member.avatar : null,
    bot: user.bot === true,
    joinedAt: typeof member?.joined_at === 'string' ? member.joined_at : null,
    roles: Array.isArray(member?.roles) ? member.roles.filter(snowflake) : [],
  }
}

function avatarUrl(t: Target, guildId: string | null) {
  const ext = (hash: string) => hash.startsWith('a_') ? 'gif' : 'png'
  if (t.serverAvatar && guildId) return `${CDN}/guilds/${guildId}/users/${t.id}/avatars/${t.serverAvatar}.${ext(t.serverAvatar)}?size=1024`
  if (t.avatar) return `${CDN}/avatars/${t.id}/${t.avatar}.${ext(t.avatar)}?size=1024`
  return `${CDN}/embed/avatars/${Number((BigInt(t.id) >> 22n) % 6n)}.png`
}

const unix = (ms: number) => Math.floor(ms / 1000)

type Reply = { content?: string; embeds?: MessageEmbed[]; poll?: unknown; private?: boolean }

/** Builds the reply for every utility command except /serverinfo. Returns null for anything else. */
export function utilityReply(name: string, payload: Data, locale: Locale, random: (max: number) => number = max => randomInt(max)): Reply | null {
  const th = locale === 'th'
  const guildId = snowflake(payload.guild_id) ? payload.guild_id : null
  const input = options(payload)

  if (name === 'avatar') {
    const t = target(payload)
    if (!t) return { content: th ? 'หาสมาชิกคนนี้ไม่เจอ' : 'Prism could not find that member.', private: true }
    const url = avatarUrl(t, guildId)
    return { embeds: [{ title: th ? `รูปโปรไฟล์ของ ${t.name}` : `${t.name}’s avatar`, url, color: COLOR, image: { url } }] }
  }

  if (name === 'userinfo') {
    const t = target(payload)
    if (!t) return { content: th ? 'หาสมาชิกคนนี้ไม่เจอ' : 'Prism could not find that member.', private: true }
    const created = unix(snowflakeTime(t.id))
    const joined = t.joinedAt ? unix(Date.parse(t.joinedAt)) : null
    const roles = t.roles.filter(id => id !== guildId)
    const shown = roles.slice(0, 15).map(id => `<@&${id}>`).join(' ')
    return { embeds: [{
      title: t.name + (t.bot ? ' 🤖' : ''), color: COLOR, thumbnail: { url: avatarUrl(t, guildId) },
      fields: [
        { name: th ? 'ผู้ใช้' : 'User', value: `<@${t.id}>\n\`${t.id}\``, inline: true },
        { name: th ? 'สร้างบัญชี' : 'Account created', value: `<t:${created}:D>\n<t:${created}:R>`, inline: true },
        ...(joined && Number.isFinite(joined) ? [{ name: th ? 'เข้าเซิร์ฟเวอร์' : 'Joined server', value: `<t:${joined}:D>\n<t:${joined}:R>`, inline: true }] : []),
        { name: (th ? 'ยศ' : 'Roles') + ` (${roles.length})`, value: roles.length ? shown + (roles.length > 15 ? ` +${roles.length - 15}` : '') : (th ? 'ไม่มี' : 'None') },
      ],
    }] }
  }

  if (name === 'roll') {
    const sides = typeof input.sides === 'number' && Number.isInteger(input.sides) && input.sides >= 2 && input.sides <= 1000 ? input.sides : 6
    const dice = typeof input.dice === 'number' && Number.isInteger(input.dice) && input.dice >= 1 && input.dice <= 10 ? input.dice : 1
    const rolls = Array.from({ length: dice }, () => random(sides) + 1)
    const total = rolls.reduce((sum, value) => sum + value, 0)
    const detail = dice > 1 ? ` (${rolls.join(' + ')})` : ''
    return { content: `🎲 ${th ? 'ทอย' : 'Rolled'} ${dice}d${sides}: **${total}**${detail}` }
  }

  if (name === 'choose') {
    const text = typeof input.options === 'string' ? input.options : ''
    const choices = text.split(/[,|\n]/).map(item => clean(item)).filter(Boolean).slice(0, 25)
    if (choices.length < 2) return { content: th ? 'ใส่ตัวเลือกอย่างน้อย 2 อย่าง คั่นด้วยเครื่องหมายจุลภาค เช่น `ข้าวมันไก่, ก๋วยเตี๋ยว, พิซซ่า`' : 'Give at least two options separated by commas, like `pizza, sushi, tacos`.', private: true }
    const pick = choices[random(choices.length)]!
    return { content: `🤔 ${th ? 'Prism เลือก' : 'Prism picks'}: **${pick}**\n-# ${choices.join(' · ')}` }
  }

  if (name === 'poll') {
    const question = typeof input.question === 'string' ? clean(input.question).slice(0, 300) : ''
    const answers = (typeof input.options === 'string' ? input.options : '').split(/[,|\n]/)
      .map(item => clean(item).slice(0, 55)).filter(Boolean).slice(0, 10)
    if (!question || answers.length < 2) return { content: th ? 'ใส่คำถามและตัวเลือกอย่างน้อย 2 ข้อ คั่นด้วยเครื่องหมายจุลภาค' : 'Give a question and at least two options separated by commas.', private: true }
    const hours = typeof input.hours === 'number' && Number.isInteger(input.hours) && input.hours >= 1 && input.hours <= 768 ? input.hours : 24
    return { poll: {
      question: { text: question },
      answers: answers.map(text => ({ poll_media: { text } })),
      duration: hours, allow_multiselect: input.multiple === true, layout_type: 1,
    } }
  }
  return null
}

/** /serverinfo from Discord's GET /guilds/{id}?with_counts=true. */
export function serverInfoEmbed(guild: unknown, locale: Locale): MessageEmbed | null {
  const g = record(guild)
  if (!g || !snowflake(g.id) || typeof g.name !== 'string') return null
  const th = locale === 'th'
  const created = unix(snowflakeTime(g.id))
  const count = (value: unknown) => typeof value === 'number' ? value.toLocaleString('en-US') : '—'
  const roles = Array.isArray(g.roles) ? g.roles.length : 0
  const emojis = Array.isArray(g.emojis) ? g.emojis.length : 0
  const icon = typeof g.icon === 'string' ? `${CDN}/icons/${g.id}/${g.icon}.${g.icon.startsWith('a_') ? 'gif' : 'png'}?size=512` : null
  const boosts = typeof g.premium_subscription_count === 'number' ? g.premium_subscription_count : 0
  return {
    title: clean(g.name) || g.id, color: COLOR, ...(icon ? { thumbnail: { url: icon } } : {}),
    ...(typeof g.description === 'string' && g.description ? { description: g.description.slice(0, 300) } : {}),
    fields: [
      { name: th ? 'เจ้าของ' : 'Owner', value: snowflake(g.owner_id) ? `<@${g.owner_id}>` : '—', inline: true },
      { name: th ? 'สร้างเมื่อ' : 'Created', value: `<t:${created}:D>\n<t:${created}:R>`, inline: true },
      { name: th ? 'สมาชิก' : 'Members', value: `${count(g.approximate_member_count)}\n🟢 ${count(g.approximate_presence_count)} ${th ? 'ออนไลน์' : 'online'}`, inline: true },
      { name: th ? 'บูสต์' : 'Boosts', value: `${boosts} (${th ? 'ระดับ' : 'level'} ${typeof g.premium_tier === 'number' ? g.premium_tier : 0})`, inline: true },
      { name: th ? 'ยศ' : 'Roles', value: String(roles), inline: true },
      { name: th ? 'อีโมจิ' : 'Emojis', value: String(emojis), inline: true },
    ],
    footer: { text: `ID ${g.id}` },
  }
}

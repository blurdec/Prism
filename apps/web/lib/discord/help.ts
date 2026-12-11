import { categories as catalogCategories, commands as catalog } from '../../components/commands/catalog'
import type { Locale } from '../i18n'
import type { MessageBody, MessageEmbed } from '../../types/discord'

// /help: an embed of the commands this server actually has (Discord's list of registered commands), each one a
// clickable command mention. With only a few commands it is one plain list; past FLAT_LIMIT lines they are grouped
// by category with a menu. Commands appear only when their module is on, because the dashboard registers them per server.

export const HELP_MENU_ID = 'prism:help:menu'
const COLOR = 0x8c9bff
/** Up to this many lines (a command with subcommands counts one per subcommand) /help is a single list. */
export const FLAT_LIMIT = 25

/** A slash command as Discord lists it: the id makes a clickable mention. */
export type RegisteredCommand = { id: string | null; name: string; description: string; subcommands: { name: string; description: string }[] }

type Category = { id: string; th: string; en: string; summaryTh: string; summaryEn: string; commands: string[]; popular: string[] }

const categories: Category[] = [
  { id: 'music', th: 'เพลง', en: 'Music', summaryTh: 'เปิดเพลงในห้องเสียง', summaryEn: 'Play music in voice',
    commands: ['play', 'queue', 'skip', 'pause', 'resume', 'stop', 'shuffle', 'clear', 'remove', 'volume', 'join', 'leave', 'setup', 'tts'], popular: ['play', 'queue', 'tts'] },
  { id: 'shards', th: 'Shards และเกม', en: 'Shards and games', summaryTh: 'เงินในเซิร์ฟเวอร์ เกม และการ์ด', summaryEn: 'Server currency, games and cards',
    commands: ['balance', 'daily', 'work', 'pay', 'leaderboard', 'history', 'coinflip', 'dice', 'slots', 'blackjack', 'cards'], popular: ['daily', 'balance', 'cards'] },
  { id: 'levels', th: 'เลเวล', en: 'Levels', summaryTh: 'XP และอันดับ', summaryEn: 'XP and rankings', commands: ['rank', 'levels'], popular: ['rank', 'levels'] },
  { id: 'community', th: 'ชุมชน', en: 'Community', summaryTh: 'โปรไฟล์และการเตือน', summaryEn: 'Profiles and reminders',
    commands: ['profile', 'stats', 'spectrum', 'goal', 'focus', 'remind', 'birthday', 'partner', 'temprole'], popular: ['profile', 'stats', 'spectrum'] },
  ...([
    ['tickets', 'ticket', 'เปิดและจัดการทิกเก็ต', 'Open and manage tickets'],
    ['moderation', 'moderation', 'สำหรับทีมงาน', 'For moderators'],
    ['voice', 'voice', 'จัดการห้องเสียงชั่วคราว', 'Manage temporary voice rooms'],
    ['events', 'events', 'จัดการกิฟอะเวย์', 'Manage giveaways'],
    ['invites', 'invites', 'ดูยอดและอันดับคำเชิญ', 'View invite totals and ranks'],
  ] as const).map(([id, category, summaryTh, summaryEn]) => {
    const labels = catalogCategories.find(item => item.id === category)!
    const commands = [...new Set(catalog.filter(item => item.category === category).map(item => item.name.slice(1).split(' ')[0]!))]
    return { id, th: labels.label, en: labels.en, summaryTh, summaryEn, commands, popular: commands.slice(0, 3) }
  }),
  { id: 'prism', th: 'Prism', en: 'Prism', summaryTh: 'สถานะบอทและคำสั่งช่วยเหลือ', summaryEn: 'Bot status and help', commands: ['help', 'ping', 'status'], popular: ['help', 'ping', 'status'] },
  { id: 'utility', th: 'ทั่วไป', en: 'Utility', summaryTh: 'ใช้ได้ทันทีไม่ต้องตั้งค่า', summaryEn: 'Ready without setup',
    commands: ['avatar', 'userinfo', 'serverinfo', 'poll', 'roll', 'choose'], popular: ['poll', 'avatar', 'serverinfo'] },
]
const custom = { id: 'custom', th: 'คำสั่งของเซิร์ฟเวอร์', en: 'Server commands', summaryTh: 'คำสั่งที่แอดมินสร้างเอง', summaryEn: 'Made by this server’s admins' }

// Thai text for Prism's own commands; English comes from Discord (the registered description).
const thaiDescriptions: Record<string, string> = {
  play: 'เปิดเพลงจากชื่อหรือลิงก์', queue: 'ดูคิวเพลง', skip: 'ข้ามเพลง', pause: 'หยุดเพลงชั่วคราว', resume: 'เล่นเพลงต่อ',
  stop: 'หยุดและล้างคิว', shuffle: 'สลับลำดับคิว', clear: 'ล้างคิว', remove: 'ลบเพลงออกจากคิว', volume: 'ปรับเสียง',
  join: 'ให้ Prism เข้าห้องเสียง', tts: 'อ่านข้อความในแชทออกเสียงในห้องเสียง', spectrum: 'ดูสเปกตรัมกิจกรรมและสี Prism ของคุณ', stats: 'ดูจำนวนข้อความ ชั่วโมงในห้องเสียง และอันดับ', goal: 'ดูเป้าหมายร่วมของเซิร์ฟเวอร์', partner: 'บันทึกพาร์ทเนอร์และโพสต์ข้อความขอบคุณ', birthday: 'บันทึกวันเกิดและดูวันเกิดที่กำลังจะมาถึง', temprole: 'ให้ยศที่หมดอายุเอง', focus: 'จับเวลาโฟกัสในห้องเสียง', leave: 'ให้ Prism ออกจากห้องเสียง', setup: 'สร้างห้องเพลงและแผงควบคุม',
  balance: 'ดู Shards ของคุณ', daily: 'รับ Shards รายวัน', work: 'ทำงานรับ Shards', pay: 'โอน Shards ให้สมาชิก',
  leaderboard: 'อันดับ Shards', history: 'ประวัติ Shards', coinflip: 'ทายหัวก้อย', dice: 'ทายลูกเต๋า', slots: 'หมุนสล็อต',
  blackjack: 'เล่นแบล็กแจ็ก', cards: 'สุ่มและดูการ์ดสะสม', rank: 'ดูเลเวลและอันดับของคุณ', levels: '10 อันดับเลเวลสูงสุด',
  profile: 'ดูหรือแก้โปรไฟล์', voice: 'จัดการห้องเสียงส่วนตัว', remind: 'ตั้งการเตือน', ticket: 'เปิด รับ หรือปิดทิกเก็ต',
  warn: 'เตือนสมาชิก', warns: 'ดูคำเตือนของสมาชิก', timeout: 'Timeout สมาชิก', kick: 'เตะสมาชิก', ban: 'แบนสมาชิก',
  purge: 'ลบข้อความล่าสุด', avatar: 'ดูรูปโปรไฟล์ของสมาชิก', userinfo: 'ดูข้อมูลบัญชีและยศของสมาชิก', serverinfo: 'ดูข้อมูลเซิร์ฟเวอร์', poll: 'สร้างโพลให้สมาชิกโหวต', roll: 'ทอยลูกเต๋า', choose: 'ให้ Prism สุ่มเลือกให้', help: 'แสดงคำสั่งทั้งหมด', ping: 'ตรวจว่า Prism ออนไลน์', status: 'ตรวจการเชื่อมต่อของ Prism',
}

const thaiSubcommands: Record<string, string> = {
  'tts join': 'ให้ Prism เข้าห้องเสียงและอ่านข้อความในห้องนี้', 'tts voice': 'เปลี่ยนภาษาเสียงอ่าน', 'tts leave': 'หยุดอ่านและออกจากห้องเสียง', 'focus start': 'เริ่มจับเวลาโฟกัสในห้องเสียงของคุณ', 'focus stop': 'หยุดจับเวลาโฟกัส', 'focus stats': 'เวลาโฟกัสของคุณและอันดับสัปดาห์นี้',
}

/** Discord's list of commands, reduced to what /help shows. */
export function readRegisteredCommands(value: unknown): RegisteredCommand[] {
  if (!Array.isArray(value)) return []
  return value.flatMap(item => {
    if (!item || typeof item !== 'object') return []
    const { id, name, description, type, options } = item as Record<string, unknown>
    if ((type !== undefined && type !== 1) || typeof name !== 'string' || !/^[\w-]{1,32}$/.test(name)) return []
    const subcommands = Array.isArray(options) ? options.flatMap(option => option && typeof option === 'object'
      && (option as { type?: unknown }).type === 1 && typeof (option as { name?: unknown }).name === 'string'
      ? [{ name: String((option as { name: string }).name), description: String((option as { description?: unknown }).description ?? '') }] : []) : []
    return [{ id: typeof id === 'string' && /^\d{17,20}$/.test(id) ? id : null, name, description: typeof description === 'string' ? description : '', subcommands }]
  })
}

/** Used when Discord's list can't be read: Prism's own command names, shown without mentions. */
export const fallbackCommands: RegisteredCommand[] = categories.flatMap(category => category.commands)
  .map(name => {
    const prefix = '/' + name
    const subcommands = catalog.filter(command => command.setup && command.name.startsWith(prefix + ' '))
      .map(command => ({ name: command.name.slice(prefix.length + 1), description: command.description.en }))
    return { id: null, name, description: catalog.find(command => command.name === prefix)?.description.en ?? '', subcommands }
  })

// Discord only runs a mention of a command with subcommands when it names one, so the overview uses the first.
const mention = (command: RegisteredCommand, sub?: string) => {
  const part = sub ?? command.subcommands[0]?.name
  const full = part ? `${command.name} ${part}` : command.name
  return command.id ? `</${full}:${command.id}>` : `\`/${full}\``
}

type Group = { id: string; label: string; summary: string; commands: RegisteredCommand[]; popular: RegisteredCommand[] }

function group(commands: RegisteredCommand[], locale: Locale): Group[] {
  const t = (th: string, en: string) => locale === 'th' ? th : en
  const byName = new Map(commands.map(command => [command.name, command]))
  const known = new Set(categories.flatMap(category => category.commands))
  const groups: Group[] = categories.flatMap(category => {
    const present = category.commands.flatMap(name => byName.get(name) ?? [])
    if (!present.length) return []
    const popular = category.popular.flatMap(name => byName.get(name) ?? [])
    return [{ id: category.id, label: t(category.th, category.en), summary: t(category.summaryTh, category.summaryEn), commands: present, popular: popular.length ? popular : present.slice(0, 3) }]
  })
  const own = commands.filter(command => !known.has(command.name))
  if (own.length) groups.splice(groups.length - 1, 0, { id: custom.id, label: t(custom.th, custom.en), summary: t(custom.summaryTh, custom.summaryEn), commands: own, popular: own.slice(0, 3) })
  return groups
}

export type HelpLinks = { dashboard: string | null; commands: string; support: string | null }

/** The /help message: the overview, or one category when `view` names it. */
export function helpMessage(input: { locale: Locale; commands: RegisteredCommand[]; view?: string | null; links: HelpLinks; live: boolean }): MessageBody {
  const { locale, links } = input
  const t = (th: string, en: string) => locale === 'th' ? th : en
  const groups = group(input.commands, locale)
  const current = groups.find(item => item.id === input.view) ?? null
  const metadata = new Map(catalog.filter(command => command.setup).map(command => [command.name, command]))
  const describe = (command: RegisteredCommand, sub?: { name: string; description: string }, detailed = false) => {
    const full = command.name + (sub ? ' ' + sub.name : '')
    const info = metadata.get('/' + full)
    const description = info?.description[locale]
      || (locale === 'th' && (sub ? thaiSubcommands[full] : thaiDescriptions[command.name]))
      || (sub ? sub.description : command.description)
    const headline = `${mention(command, sub?.name)} — ${description}`
    if (!detailed || !info?.setup) return headline
    const example = typeof info.example === 'string' ? info.example : info.example[locale]
    const setup = new URL(info.setup.guide, links.commands)
    const dashboard = links.dashboard ? new URL(links.dashboard) : null
    if (dashboard && /^\/dashboard\/\d+$/.test(dashboard.pathname)) {
      dashboard.searchParams.set('view', info.setup.view)
      setup.href = dashboard.href
    }
    const permissions = [
      info.actor?.length ? `${t('ผู้ใช้', 'User')} ${info.actor.join(', ')}` : '',
      info.bot?.length ? `${t('บอท', 'Bot')} ${info.bot.join(', ')}` : '',
    ].filter(Boolean)
    return `${headline}\n-# \`${example}\` · ${[...permissions, `[${t('ตั้งค่า', 'Setup')}](<${setup}>)`].join(' · ')}`
  }

  const lineOf = (command: RegisteredCommand, detailed = false) => command.subcommands.length
    ? command.subcommands.map(sub => describe(command, sub, detailed))
    : [describe(command, undefined, detailed)]
  const all = groups.flatMap(item => item.commands)
  const plainLines = all.flatMap(command => lineOf(command, true))
  const flat = all.reduce((total, command) => total + Math.max(1, command.subcommands.length), 0) <= FLAT_LIMIT
    && plainLines.join('\n').length < 3_900

  let embed: MessageEmbed
  if (flat) {
    embed = {
      title: t('คำสั่งของ Prism', 'Prism commands'), color: COLOR,
      description: [t('กดชื่อคำสั่งเพื่อใช้งานได้เลย', 'Click a command to use it.'), '', ...plainLines].join('\n').slice(0, 4000),
    }
  } else if (current) {
    const lines = current.commands.flatMap(command => lineOf(command, true))
    embed = { title: `${current.label}`, color: COLOR, description: `${current.summary}\n\n${lines.join('\n')}`.slice(0, 4000) }
  } else {
    const blocks = groups.map(item => `${item.popular.map(command => mention(command)).join(' ')}\n-# ${item.label}`)
    embed = {
      title: 'Prism', color: COLOR,
      description: [
        t('คำสั่งที่ใช้บ่อยอยู่ด้านล่าง คำสั่งอื่นแยกตามหมวดในเมนู', 'Here are the most used commands. The rest are sorted by category in the menu.'),
        '', `**${t('คำสั่งยอดนิยม', 'Popular commands')}**`, ...blocks,
      ].join('\n').slice(0, 4000),
    }
  }
  embed.footer = { text: input.live
    ? t('คำสั่งอื่นจะขึ้นเมื่อแอดมินเปิดระบบนั้นในแดชบอร์ด', 'More commands appear once an admin turns their module on in the dashboard.')
    : t('ตอนนี้อ่านรายการคำสั่งจาก Discord ไม่ได้ จึงแสดงชื่อคำสั่งแทน', 'Discord’s command list couldn’t be read, so command names are shown instead.') }

  const buttons = [
    ...(links.dashboard ? [{ type: 2 as const, style: 5 as const, label: t('แดชบอร์ด', 'Dashboard'), url: links.dashboard }] : []),
    { type: 2 as const, style: 5 as const, label: t('คำสั่งทั้งหมด', 'All commands'), url: links.commands },
    ...(links.support ? [{ type: 2 as const, style: 5 as const, label: t('ขอความช่วยเหลือ', 'Support'), url: links.support }] : []),
  ]
  return {
    content: '', allowed_mentions: { parse: [] }, embeds: [embed],
    components: flat ? [{ type: 1, components: buttons }] : [
      { type: 1, components: [{
        type: 3, custom_id: HELP_MENU_ID, placeholder: t('เลือกหมวดคำสั่ง', 'Choose a category'),
        options: [
          { label: t('หน้าแรก', 'Overview'), value: 'home', description: t('คำสั่งยอดนิยม', 'Popular commands'), default: !current },
          ...groups.slice(0, 24).map(item => ({ label: item.label, value: item.id, description: `${item.summary} · ${item.commands.length}`.slice(0, 100), default: item.id === current?.id })),
        ],
      }] },
      { type: 1, components: buttons },
    ],
  }
}

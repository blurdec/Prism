// Used by Discord help repair and the release script.
type Option = {
  type: number
  name: string
  description: string
  required?: true
  options?: Option[]
  min_value?: number
  max_value?: number
  max_length?: number
}

type Definition = {
  name: string
  description: string
  description_localizations: { th: string }
  default_member_permissions?: string
  options?: Option[]
}

const giveawayId: Option = { type: 3, name: 'id', description: 'Giveaway number shown in the dashboard', required: true }
const definitions: Definition[] = [
  { name: 'help', description: 'Show the Prism command list', description_localizations: { th: 'แสดงรายการคำสั่งของ Prism' } },
  { name: 'ping', description: 'Check whether Prism is online', description_localizations: { th: 'ตรวจว่า Prism ออนไลน์' } },
  { name: 'status', description: 'Check the Prism interactions connection', description_localizations: { th: 'ตรวจการเชื่อมต่อ Interaction ของ Prism' } },
  { name: 'giveaway', description: 'Manage a giveaway from the dashboard', description_localizations: { th: 'จัดการกิฟอะเวย์จากแดชบอร์ด' },
    default_member_permissions: '32', options: [
      { type: 1, name: 'end', description: 'End a running giveaway and draw winners', options: [giveawayId] },
      { type: 1, name: 'reroll', description: 'Draw replacement winners for an ended giveaway', options: [giveawayId] },
    ] },
  { name: 'invites', description: 'See your tracked invites over the past 30 days', description_localizations: { th: 'ดูยอดคำเชิญของคุณใน 30 วันที่ผ่านมา' } },
  { name: 'invite', description: 'See the server’s invite report', description_localizations: { th: 'ดูรายงานคำเชิญของเซิร์ฟเวอร์' },
    options: [{ type: 1, name: 'leaderboard', description: 'Show the top tracked inviters over the past 30 days' }] },
  // Everyday commands that work without any setup (lib/discord/utility-commands.ts).
  { name: 'avatar', description: 'Show a member’s profile picture', description_localizations: { th: 'ดูรูปโปรไฟล์ของสมาชิก' },
    options: [{ type: 6, name: 'user', description: 'Whose picture (you if empty)' }] },
  { name: 'userinfo', description: 'Show a member’s account and server details', description_localizations: { th: 'ดูข้อมูลบัญชีและยศของสมาชิก' },
    options: [{ type: 6, name: 'user', description: 'Who to show (you if empty)' }] },
  { name: 'serverinfo', description: 'Show this server’s members, boosts and details', description_localizations: { th: 'ดูข้อมูลเซิร์ฟเวอร์ สมาชิก และบูสต์' } },
  { name: 'poll', description: 'Start a Discord poll', description_localizations: { th: 'สร้างโพลให้สมาชิกโหวต' }, options: [
    { type: 3, name: 'question', description: 'The question', required: true, max_length: 300 },
    { type: 3, name: 'options', description: 'Answers separated by commas, 2 to 10', required: true, max_length: 600 },
    { type: 4, name: 'hours', description: 'How long the poll stays open (default 24)', min_value: 1, max_value: 768 },
    { type: 5, name: 'multiple', description: 'Allow picking more than one answer' },
  ] },
  { name: 'roll', description: 'Roll dice', description_localizations: { th: 'ทอยลูกเต๋า' }, options: [
    { type: 4, name: 'sides', description: 'Sides on each die (default 6)', min_value: 2, max_value: 1000 },
    { type: 4, name: 'dice', description: 'How many dice (default 1)', min_value: 1, max_value: 10 },
  ] },
  { name: 'choose', description: 'Let Prism pick one option for you', description_localizations: { th: 'ให้ Prism สุ่มเลือกให้' },
    options: [{ type: 3, name: 'options', description: 'Options separated by commas', required: true, max_length: 600 }] },
]

export const globalCommands = definitions.map(command => ({ ...command, type: 1, contexts: [0] }))

function optionsMatch(actual: unknown, expected: Option[] = []): boolean {
  const options = Array.isArray(actual) ? actual : []
  return options.length === expected.length && expected.every((wanted, index) => {
    const option: unknown = options[index]
    if (!option || typeof option !== 'object') return false
    const { name, description, type, required, options: children, min_value: min, max_value: max, max_length: length } = option as Record<string, unknown>
    // Discord leaves out limits that are not set; a changed limit must count as a change, or Discord keeps the old one.
    return name === wanted.name && description === wanted.description && type === wanted.type
      && (required === true) === (wanted.required === true) && (min ?? undefined) === wanted.min_value
      && (max ?? undefined) === wanted.max_value && (length ?? undefined) === wanted.max_length && optionsMatch(children, wanted.options)
  })
}

export function globalCommandsMatch(listed: unknown[]) {
  if (listed.length !== globalCommands.length) return false
  return globalCommands.every(wanted => listed.some(item => {
    if (!item || typeof item !== 'object') return false
    const { name, description, description_localizations: localized, default_member_permissions: permissions, options, contexts } = item as Record<string, unknown>
    if (!Array.isArray(contexts) || contexts.length !== wanted.contexts.length || wanted.contexts.some((value, index) => contexts[index] !== value)) return false
    const th = localized && typeof localized === 'object' ? (localized as Record<string, unknown>).th : undefined
    return name === wanted.name && description === wanted.description && th === wanted.description_localizations.th
      && (permissions ?? undefined) === wanted.default_member_permissions && optionsMatch(options, wanted.options)
  }))
}

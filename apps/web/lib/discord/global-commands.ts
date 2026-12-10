// Used by Discord help repair and the release script.
type Option = {
  type: number
  name: string
  description: string
  required?: true
  options?: Option[]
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
]

export const globalCommands = definitions.map(command => ({ ...command, type: 1, contexts: [0] }))

function optionsMatch(actual: unknown, expected: Option[] = []): boolean {
  const options = Array.isArray(actual) ? actual : []
  return options.length === expected.length && expected.every((wanted, index) => {
    const option: unknown = options[index]
    if (!option || typeof option !== 'object') return false
    const { name, description, type, required, options: children } = option as Record<string, unknown>
    return name === wanted.name && description === wanted.description && type === wanted.type
      && (required === true) === (wanted.required === true) && optionsMatch(children, wanted.options)
  })
}

export function globalCommandsMatch(listed: unknown[]) {
  if (listed.length !== globalCommands.length) return false
  return globalCommands.every(wanted => listed.some(item => {
    if (!item || typeof item !== 'object') return false
    const { name, description, description_localizations: localized, default_member_permissions: permissions, options } = item as Record<string, unknown>
    const th = localized && typeof localized === 'object' ? (localized as Record<string, unknown>).th : undefined
    return name === wanted.name && description === wanted.description && th === wanted.description_localizations.th
      && (permissions ?? undefined) === wanted.default_member_permissions && optionsMatch(options, wanted.options)
  }))
}

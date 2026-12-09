// Prism's global slash commands. scripts/register-global-commands.mjs keeps its own copy of this list (it runs
// without the TypeScript build); change both together. /help also puts these back if Discord holds an older set.
export const globalCommands = [
  { name: 'help', description: 'Show the Prism command list', description_localizations: { th: 'แสดงรายการคำสั่งของ Prism' } },
  { name: 'ping', description: 'Check whether Prism is online', description_localizations: { th: 'ตรวจว่า Prism ออนไลน์' } },
  { name: 'status', description: 'Check the Prism interactions connection', description_localizations: { th: 'ตรวจการเชื่อมต่อ Interaction ของ Prism' } },
].map(command => ({ ...command, type: 1, contexts: [0] }))

/** Whether Discord's global commands are exactly Prism's: same names, descriptions and Thai descriptions. */
export function globalCommandsMatch(listed: unknown[]) {
  if (listed.length !== globalCommands.length) return false
  return globalCommands.every(wanted => listed.some(item => {
    if (!item || typeof item !== 'object') return false
    const { name, description, description_localizations: localized } = item as Record<string, unknown>
    const th = localized && typeof localized === 'object' ? (localized as Record<string, unknown>).th : undefined
    return name === wanted.name && description === wanted.description && th === wanted.description_localizations.th
  }))
}

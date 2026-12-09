// Sets Prism's global slash commands to /help, /ping and /status.
// This replaces every global command of the application, so any older global command disappears from Discord.
// Per-server commands (/play, /rank, /setup, ...) are not touched: the dashboard manages those when you save.
// Same list as lib/discord/global-commands.ts (which /help uses to repair an outdated set); change both together.
// Run from apps/web: DISCORD_APPLICATION_ID=... DISCORD_BOT_TOKEN=... node scripts/register-global-commands.mjs
const applicationId = process.env.DISCORD_APPLICATION_ID
const token = process.env.DISCORD_BOT_TOKEN?.trim()
const isId = value => typeof value === 'string' && /^[1-9]\d{16,19}$/.test(value) && BigInt(value) <= 18446744073709551615n

if (!isId(applicationId) || !token) throw new Error('Configure DISCORD_APPLICATION_ID and DISCORD_BOT_TOKEN.')

const commands = [
  { name: 'help', description: 'Show the Prism command list', description_localizations: { th: 'แสดงรายการคำสั่งของ Prism' } },
  { name: 'ping', description: 'Check whether Prism is online', description_localizations: { th: 'ตรวจว่า Prism ออนไลน์' } },
  { name: 'status', description: 'Check the Prism interactions connection', description_localizations: { th: 'ตรวจการเชื่อมต่อ Interaction ของ Prism' } },
].map(command => ({ ...command, type: 1, contexts: [0] }))

const response = await fetch(`https://discord.com/api/v10/applications/${applicationId}/commands`, {
  method: 'PUT', body: JSON.stringify(commands), redirect: 'error', signal: AbortSignal.timeout(10_000),
  headers: { Authorization: `Bot ${token}`, 'Content-Type': 'application/json' },
})
await response.body?.cancel().catch(() => {})
if (!response.ok) throw new Error(`Discord rejected the global commands (HTTP ${response.status}).`)
console.log('Global commands are now /help, /ping and /status. Discord can take a few minutes to show the change.')

// Replaces all global commands with Prism’s definitions. Per-server module commands remain unchanged.
// Run with Node 24 from apps/web: node scripts/register-global-commands.mjs
import { globalCommands as commands } from '../lib/discord/global-commands.ts'

const applicationId = process.env.DISCORD_APPLICATION_ID
const token = process.env.DISCORD_BOT_TOKEN?.trim()
const isId = value => typeof value === 'string' && /^[1-9]\d{16,19}$/.test(value) && BigInt(value) <= 18446744073709551615n

if (!isId(applicationId) || !token) throw new Error('Configure DISCORD_APPLICATION_ID and DISCORD_BOT_TOKEN.')

const response = await fetch(`https://discord.com/api/v10/applications/${applicationId}/commands`, {
  method: 'PUT', body: JSON.stringify(commands), redirect: 'error', signal: AbortSignal.timeout(10_000),
  headers: { Authorization: `Bot ${token}`, 'Content-Type': 'application/json' },
})
await response.body?.cancel().catch(() => {})
if (!response.ok) throw new Error(`Discord rejected the global commands (HTTP ${response.status}).`)
console.log('Registered ' + commands.map(command => '/' + command.name).join(', ') + '.')

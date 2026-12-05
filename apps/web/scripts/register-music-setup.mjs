const applicationId = process.env.DISCORD_APPLICATION_ID
const token = process.env.DISCORD_BOT_TOKEN?.trim()
const guilds = [...new Set(process.env.PRISM_MUSIC_GUILD_IDS?.split(',').map(id => id.trim()).filter(Boolean))]
const isId = value => typeof value === 'string' && /^[1-9]\d{16,19}$/.test(value) && BigInt(value) <= 18446744073709551615n

if (!isId(applicationId) || !token || !guilds.length || guilds.length > 25 || guilds.some(id => !isId(id))) {
  throw new Error('Configure DISCORD_APPLICATION_ID, DISCORD_BOT_TOKEN and PRISM_MUSIC_GUILD_IDS.')
}

const headers = { Authorization: `Bot ${token}`, 'Content-Type': 'application/json' }
const description = 'Create the Prism Music rooms and publish the music panel'
const request = (url, init) => fetch(url, { ...init, headers, redirect: 'error', signal: AbortSignal.timeout(10_000) })

for (const guildId of guilds) {
  const url = `https://discord.com/api/v10/applications/${applicationId}/guilds/${guildId}/commands`
  const listed = await request(url)
  if (!listed.ok) throw new Error(`Could not check existing guild commands (HTTP ${listed.status}).`)
  const commands = await listed.json()
  if (!Array.isArray(commands)) throw new Error('Discord returned an invalid command list.')
  if (commands.some(command => command.type === 1 && command.name === 'setup' && command.description !== description)) {
    throw new Error('This guild already has a different /setup command. Resolve the name conflict before continuing.')
  }
  const response = await request(url, { method: 'POST',
    body: JSON.stringify({ name: 'setup', type: 1, description, default_member_permissions: '16' }),
  })
  await response.body?.cancel().catch(() => {})
  if (!response.ok) throw new Error(`Discord rejected /setup registration (HTTP ${response.status}).`)
  console.log('Registered /setup for one configured server.')
}

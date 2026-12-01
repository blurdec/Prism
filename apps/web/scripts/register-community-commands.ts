import { communityCommands } from '../lib/discord/community-commands'
import { isSnowflake } from '../types/discord'

async function main() {
  const args = process.argv.slice(2)
  if (args.length > 1 || (args.length === 1 && args[0] !== '--apply')) {
    throw new Error('Usage: npm run discord:register-community [-- --apply]')
  }

  const commands = Object.values(communityCommands)
  if (args.length === 0) {
    console.log(JSON.stringify(commands, null, 2))
    return
  }

  const { DISCORD_APPLICATION_ID: appId, DISCORD_TEST_GUILD_ID: guildId, DISCORD_BOT_TOKEN: token } = process.env
  if (!isSnowflake(appId) || !isSnowflake(guildId) || !token?.trim()) {
    throw new Error('Set DISCORD_APPLICATION_ID, DISCORD_TEST_GUILD_ID and DISCORD_BOT_TOKEN locally.')
  }
  const endpoint = `https://discord.com/api/v10/applications/${appId}/guilds/${guildId}/commands`

  for (const command of commands) {
    const response = await fetch(endpoint, {
      method: 'POST',
      headers: { Authorization: `Bot ${token.trim()}`, 'Content-Type': 'application/json' },
      body: JSON.stringify(command),
      redirect: 'error',
      signal: AbortSignal.timeout(10_000),
    })
    await response.body?.cancel().catch(() => {})
    if (!response.ok) throw new Error(`Discord returned HTTP ${response.status} for /${command.name}`)
    console.log(`Registered /${command.name} in guild ${guildId}`)
  }
}

main().catch(error => {
  console.error(error instanceof Error ? error.message : 'Command registration failed')
  process.exitCode = 1
})

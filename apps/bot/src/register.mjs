import { isSnowflake } from '../../web/types/discord.ts'
import { commands } from './commands.mjs'

async function main() {
  const args = process.argv.slice(2)
  if (!args.length) {
    console.log(JSON.stringify(commands, null, 2))
    return
  }
  if (args.length !== 1 || args[0] !== '--apply') throw new Error('Usage: npm run register [-- --apply]')

  const { DISCORD_APPLICATION_ID: appId, DISCORD_TEST_GUILD_ID: guildId, DISCORD_BOT_TOKEN: token } = process.env
  if (!isSnowflake(appId) || !isSnowflake(guildId) || !token?.trim()) {
    throw new Error('Set DISCORD_APPLICATION_ID, DISCORD_TEST_GUILD_ID and DISCORD_BOT_TOKEN in apps/bot/.env')
  }
  const { REST, Routes } = await import('discord.js')
  const rest = new REST({ version: '10' }).setToken(token.trim())
  for (const command of commands) {
    await rest.post(Routes.applicationGuildCommands(appId, guildId), { body: command })
    console.log(`Registered /${command.name} in guild ${guildId}`)
  }
}

main().catch(error => {
  console.error('Registration failed:', error.name === 'Error' ? error.message : (error.code ?? error.name))
  process.exitCode = 1
})

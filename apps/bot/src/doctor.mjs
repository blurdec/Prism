import { spawnSync } from 'node:child_process'
import { isSnowflake } from '../../web/types/discord.ts'
import { listTracks } from './music-files.mjs'

const { DISCORD_APPLICATION_ID: appId, DISCORD_TEST_GUILD_ID: guildId, DISCORD_BOT_TOKEN } = process.env
const token = DISCORD_BOT_TOKEN?.trim()

async function discord(path) {
  const result = await fetch(`https://discord.com/api/v10${path}`, {
    headers: { Authorization: `Bot ${token}` }, redirect: 'error', signal: AbortSignal.timeout(8000),
  })
  if (!result.ok) throw new Error(`Discord ${path} returned HTTP ${result.status}`)
  return result.json()
}

async function main() {
  if (!isSnowflake(appId) || !isSnowflake(guildId) || !token) {
    throw new Error('Set DISCORD_APPLICATION_ID, DISCORD_TEST_GUILD_ID and DISCORD_BOT_TOKEN in apps/bot/.env')
  }
  const app = await discord('/applications/@me')
  if (app.id !== appId) throw new Error('DISCORD_APPLICATION_ID does not match the bot token')
  if (app.interactions_endpoint_url) throw new Error('Use an app with an empty Interactions Endpoint URL for Gateway commands')
  const guild = await discord(`/guilds/${guildId}`)
  console.log(`App ${app.name} is installed in test guild ${guild.name}`)

  const folder = process.env.PRISM_MUSIC_DIR || './music'
  const tracks = await listTracks(folder).catch(error => {
    console.warn('Music folder:', error.code ?? error.name)
    return []
  })
  const ffmpeg = spawnSync(process.env.PRISM_FFMPEG || 'ffmpeg', ['-version'], { stdio: 'ignore', timeout: 4000 })
  console.log(`Music: ${tracks.length} audio files · FFmpeg ${ffmpeg.status === 0 ? 'ready' : 'unavailable'}`)
}

main().catch(error => {
  console.error('Prism setup:', error instanceof Error ? error.message : 'connection failed')
  process.exitCode = 1
})

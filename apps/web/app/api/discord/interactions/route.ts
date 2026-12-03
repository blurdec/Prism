import { changeButtonRole } from '@/lib/discord/button-roles'
import { isSnowflake } from '@/types/discord'
import { after } from 'next/server'
import { handleInteraction } from '../../../../lib/discord/handler'
import { editOriginal } from '../../../../lib/discord/follow-up'

export const runtime = 'nodejs'
export const maxDuration = 30

export async function POST(request: Request) {
  const discordBotId = process.env.DISCORD_APPLICATION_ID
  const discordBotToken = process.env.DISCORD_BOT_TOKEN?.trim()
  const secret = process.env.DASHBOARD_SESSION_SECRET
  const config = isSnowflake(discordBotId) && discordBotToken ? { discordBotId, discordBotToken } : null
  return handleInteraction(request, {
    publicKeyHex: process.env.DISCORD_PUBLIC_KEY,
    applicationId: process.env.DISCORD_APPLICATION_ID,
    schedule: after,
    edit: editOriginal,
    changeRole: config && secret && /^[a-f0-9]{64}$/i.test(secret) ? input => changeButtonRole(config, secret, input) : undefined,
  })
}

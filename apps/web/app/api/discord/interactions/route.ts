import { after } from 'next/server'
import { handleInteraction } from '../../../../lib/discord/handler'
import { editOriginal } from '../../../../lib/discord/follow-up'

export const runtime = 'nodejs'
export const maxDuration = 30

export async function POST(request: Request) {
  return handleInteraction(request, {
    publicKeyHex: process.env.DISCORD_PUBLIC_KEY,
    applicationId: process.env.DISCORD_APPLICATION_ID,
    schedule: after,
    edit: editOriginal,
  })
}

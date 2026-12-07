import type { NextRequest } from 'next/server'
import { parseFaq } from '@/lib/community/faq'
import { publishFaq, readFaq } from '@/lib/community/faq-server'
import { createSettingsRateLimiter } from '@/lib/dashboard/settings-request'
import { canUseNotificationChannel, listMessageChannels } from '@/lib/notifications/discord'
import { authorize, fail, json } from '@/lib/safety/request'
import { discordFailureResponse } from '@/lib/dashboard/discord'

export const runtime = 'nodejs'

const reads = createSettingsRateLimiter(20, 60_000, 1024)
const writes = createSettingsRateLimiter(6, 60_000, 1024)
const invalid = 'Choose a channel and enter between one and eight questions and answers.'

export async function GET(request: NextRequest) {
  const auth = await authorize(request, false, reads)
  if (auth instanceof Response) return auth
  try {
    const [panel, channels] = await Promise.all([
      readFaq(auth.config, auth.guildId), listMessageChannels(auth.bot, auth.guildId, auth.viewer.id),
    ])
    return json({ panel: channels.some(channel => channel.id === panel?.channelId) ? panel : null, channels })
  } catch (error) {
    return discordFailureResponse(error) ?? fail(502, 'Could not load the FAQ editor.')
  }
}

export async function POST(request: NextRequest) {
  const auth = await authorize(request, true, writes, 16_384, changes => parseFaq(changes) ? null : invalid)
  if (auth instanceof Response) return auth
  const draft = parseFaq(auth.changes)
  if (!draft) return fail(400, invalid)
  try {
    if (!await canUseNotificationChannel(auth.bot, auth.guildId, draft.channelId, auth.viewer.id, false)) {
      return fail(403, 'Choose a channel where both you and Prism can view and send messages.')
    }
    const result = await publishFaq(auth.config, auth.bot, auth.guildId, draft)
    if ('panel' in result) return json({ panel: result.panel, moved: result.moved })
    if (result.status === 409) return fail(409, 'Another FAQ update is running. Try again in a moment.')
    if (result.status === 429) return fail(429, 'Discord is limiting message changes. Try again shortly.')
    return fail(502, 'Discord did not confirm the FAQ update. Refresh before retrying.')
  } catch {
    return fail(502, 'Could not publish the FAQ. Refresh before retrying.')
  }
}

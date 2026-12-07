import type { NextRequest } from 'next/server'
import { parseSuggestionChange, suggestionStates } from '@/lib/community/suggestions'
import { listSuggestions, publishSuggestionPanel, readSuggestionPanel, reviewSuggestion } from '@/lib/community/suggestions-server'
import { createSettingsRateLimiter } from '@/lib/dashboard/settings-request'
import { canUseNotificationChannel, listMessageChannels } from '@/lib/notifications/discord'
import { authorize, fail, json } from '@/lib/safety/request'
import { discordFailureResponse } from '@/lib/dashboard/discord'

export const runtime = 'nodejs'

const reads = createSettingsRateLimiter(30, 60_000, 1024)
const writes = createSettingsRateLimiter(10, 60_000, 1024)
const invalid = 'Choose a channel or enter a valid review decision.'

export async function GET(request: NextRequest) {
  const auth = await authorize(request, false, reads)
  if (auth instanceof Response) return auth
  const filter = request.nextUrl.searchParams.get('status') ?? 'pending'
  const status = suggestionStates.find(item => item === filter)
  const page = Number(request.nextUrl.searchParams.get('page') ?? '1')
  if (!status || !Number.isSafeInteger(page) || page < 1 || page > 40) return fail(400, 'Invalid suggestion queue filter.')
  const { config, bot, guildId, viewer } = auth
  try {
    const [panel, channels, queue] = await Promise.all([
      readSuggestionPanel(config, guildId),
      listMessageChannels(bot, guildId, viewer.id),
      listSuggestions(config, guildId, status, page),
    ])
    return json({ panel: channels.some(channel => channel.id === panel?.channelId) ? panel : null, channels, ...queue })
  } catch (error) {
    return discordFailureResponse(error) ?? fail(502, 'Could not load the suggestion queue. Try again.')
  }
}

export async function POST(request: NextRequest) {
  const auth = await authorize(request, true, writes, 4096, value => parseSuggestionChange(value) ? null : invalid)
  if (auth instanceof Response) return auth
  const action = parseSuggestionChange(auth.changes)
  if (!action) return fail(400, invalid)
  const { config, bot, guildId, viewer } = auth
  try {
    if (action.action === 'review') {
      return await reviewSuggestion(config, guildId, action.id, viewer.id, action.status, action.note)
        ? json({ reviewed: true }) : fail(409, 'This suggestion was already reviewed or is no longer available.')
    }
    if (!await canUseNotificationChannel(bot, guildId, action.channelId, viewer.id, false))
      return fail(403, 'Choose a channel where you and Prism can view and send messages.')
    const result = await publishSuggestionPanel(config, bot, guildId, action.channelId)
    if ('panel' in result) return json({ panel: result.panel, moved: result.moved })
    if (result.status === 409) return fail(409, 'Another suggestion panel update is running. Try again.')
    if (result.status === 429) return fail(429, 'Discord is limiting message changes. Try again shortly.')
    return fail(502, 'Discord did not confirm the panel update. Refresh before trying again.')
  } catch {
    return fail(502, 'Could not confirm the change. Refresh before trying again.')
  }
}

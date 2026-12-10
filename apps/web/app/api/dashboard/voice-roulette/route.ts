import { createHash } from 'node:crypto'
import type { NextRequest } from 'next/server'
import { discordOAuthConfig } from '@/lib/dashboard/config'
import { DiscordRequestError, discordFailureResponse, readDiscordIdentity } from '@/lib/dashboard/discord'
import { cookieName, readSession } from '@/lib/dashboard/session'
import { createSettingsRateLimiter, readSettingsRequest } from '@/lib/dashboard/settings-request'
import { parseVoiceRoulettePanel, voiceRoulettePayload } from '@/lib/discord/voice-roulette'
import { canUseNotificationChannel, discordFetch, listEmbedChannels } from '@/lib/notifications/discord'
import { isRecord } from '@/lib/notifications/template'
import { isSnowflake } from '@/types/discord'

// Posts the random voice room panel. Same checks as Button roles: a signed-in manager of the server,
// and a channel where both the viewer and Prism can post.
export const runtime = 'nodejs'
const readLimit = createSettingsRateLimiter(20, 60_000, 1024)
const publishLimit = createSettingsRateLimiter(5, 60_000, 1024)

const json = (body: unknown, status = 200) => Response.json(body, { status, headers: { 'Cache-Control': 'no-store' } })
const fail = (status: number, error: string) => json({ error }, status)

async function handle(request: NextRequest, publish: boolean) {
  const auth = discordOAuthConfig()
  const discordBotToken = process.env.DISCORD_BOT_TOKEN?.trim()
  if (!auth || !discordBotToken) return fail(503, 'Prism’s Discord connection is not configured.')
  if (request.nextUrl.origin !== auth.origin || (publish && request.headers.get('origin') !== auth.origin)) return fail(403, 'Request origin could not be verified.')
  const session = readSession(auth, request.cookies.get(cookieName(auth, 'session'))?.value)
  if (!session) return fail(401, 'Sign in with Discord to continue.')
  if ((publish ? publishLimit : readLimit)(createHash('sha256').update(session.accessToken).digest('hex')) !== null) return fail(429, 'Too many requests. Try again in a minute.')

  let guildId: string | undefined = request.nextUrl.searchParams.get('guildId') ?? undefined
  let input: { channelId: string; panel: NonNullable<ReturnType<typeof parseVoiceRoulettePanel>> } | null = null
  if (publish) {
    if (request.headers.get('content-type')?.split(';')[0]?.trim() !== 'application/json') return fail(415, 'Expected JSON.')
    const parsed = await readSettingsRequest(request, 4096)
    if ('error' in parsed) return fail(parsed.error === 'request_too_large' ? 413 : 400, 'Invalid panel request.')
    guildId = parsed.body.guildId
    const changes = parsed.body.changes
    const panel = isRecord(changes) ? parseVoiceRoulettePanel(changes) : null
    if (!isRecord(changes) || !isSnowflake(changes.channelId) || !panel) return fail(400, 'Choose a channel, enter a message and use an https image link.')
    input = { channelId: changes.channelId, panel }
  }
  if (!isSnowflake(guildId)) return fail(400, 'Invalid Discord server.')

  try {
    const { viewer, guilds } = await readDiscordIdentity(session.accessToken)
    if (!guilds.some(guild => guild.id === guildId)) return fail(403, 'You cannot manage this server.')
    const config = { discordBotId: auth.clientId, discordBotToken }
    if (!input) return json({ channels: await listEmbedChannels(config, guildId, viewer.id) })
    if (!await canUseNotificationChannel(config, guildId, input.channelId, viewer.id, true, true)) return fail(403, 'Prism or your account cannot post in this channel.')
    const response = await discordFetch(config, `/channels/${input.channelId}/messages`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        ...voiceRoulettePayload(input.panel), enforce_nonce: true,
        nonce: createHash('sha256').update(`vroom:${guildId}:${viewer.id}:${JSON.stringify(input)}`).digest('hex').slice(0, 24),
      }),
    })
    if (!response.ok) {
      await response.body?.cancel().catch(() => {})
      return response.status >= 500 ? fail(502, 'Discord did not confirm delivery. Check the channel before retrying.')
        : fail(422, 'Discord did not accept the panel. Check the channel permissions and the image link.')
    }
    const message: unknown = await response.json()
    if (!isRecord(message) || !isSnowflake(message.id)) return fail(502, 'Could not confirm delivery. Check the channel.')
    return json({ url: `https://discord.com/channels/${guildId}/${input.channelId}/${message.id}` }, 201)
  } catch (error) {
    if (error instanceof DiscordRequestError && error.status === 401) return fail(401, 'Reconnect your Discord account.')
    return discordFailureResponse(error) ?? fail(503, input ? 'Could not confirm delivery. Check the channel before retrying.' : 'Could not load data from Discord.')
  }
}

export async function GET(request: NextRequest) {
  return handle(request, false)
}

export async function POST(request: NextRequest) {
  return handle(request, true)
}

import type { NextRequest } from 'next/server'
import { dashboardConfig } from '@/lib/dashboard/config'
import { discordFailure, readDiscordIdentity } from '@/lib/dashboard/discord'
import { memberGuildPermissions, roleList } from '@/lib/dashboard/role-hierarchy'
import { cookieName, readSession } from '@/lib/dashboard/session'
import { audit, readCommunitySettings, readTranscript } from '@/lib/community/database'
import { isRecord, managerModules } from '@/lib/community/settings'
import { parseTranscript, verifyTranscriptLink, type Transcript } from '@/lib/community/tickets'
import { permissionBits as p } from '@/lib/discord/permissions'
import { discordRead } from '@/lib/notifications/discord'
import { isSnowflake } from '@/types/discord'

export const runtime = 'nodejs'

const headers = { 'Cache-Control': 'no-store, private', 'Referrer-Policy': 'no-referrer', 'X-Robots-Tag': 'noindex, nofollow', 'X-Content-Type-Options': 'nosniff', Vary: 'Accept' }
const missing = () => Response.json({ error: 'This transcript link has expired or does not exist.' }, { status: 404, headers })
const signIn = () => Response.json({ error: 'Sign in to Prism with the same Discord account, then request a new link.' }, { status: 401, headers })

function transcriptText(transcript: Transcript) {
  const lines = [
    `Ticket #${transcript.ticketId} · ${transcript.channelName}`,
    `Opened: ${transcript.openedAt} · Closed: ${transcript.closedAt}`,
    ...(transcript.truncated ? ['Only the latest 1,000 messages are included.'] : []),
    ...transcript.messages.map(message => [
      '', `[${message.at}] ${message.author}${message.edited ? ' (edited)' : ''}`, message.content,
      ...message.components,
      ...message.embeds.flatMap(embed => [embed.title, embed.description].filter(Boolean)),
      ...message.attachments.map(file => `Attachment: ${file.name} (${file.size} bytes)`),
    ].join('\n')),
  ]
  return lines.join('\n')
}

// A short-lived link identifies its recipient. Recheck guild membership and permissions before reading content.
export async function GET(request: NextRequest, { params }: { params: Promise<{ ticketId: string }> }) {
  const config = dashboardConfig()
  const token = process.env.DISCORD_BOT_TOKEN?.trim()
  if (!config || !token) return Response.json({ error: 'Transcripts are not configured.' }, { status: 503, headers })
  if (request.nextUrl.origin !== config.origin) return missing()
  const { ticketId } = await params
  const link = verifyTranscriptLink(config.sessionSecret, ticketId, request.nextUrl.searchParams)
  if (!link) return missing()
  const session = readSession(config, request.cookies.get(cookieName(config, 'session'))?.value)
  if (!session) return signIn()
  try {
    const { viewer } = await readDiscordIdentity(session.accessToken)
    if (viewer.id !== link.viewerId) return missing()
    const bot = { discordBotId: config.clientId, discordBotToken: token }
    const [guild, member, roles] = await Promise.all([
      discordRead(bot, `/guilds/${link.guildId}`, { fresh: true }),
      discordRead(bot, `/guilds/${link.guildId}/members/${viewer.id}`, { fresh: true }),
      discordRead(bot, `/guilds/${link.guildId}/roles`, { fresh: true }),
    ])
    if (!isRecord(guild) || !isRecord(member) || !Array.isArray(member.roles) || !Array.isArray(roles)) return missing()
    const memberRoles = member.roles.filter(isSnowflake)
    const canManageGuild = (memberGuildPermissions(roleList(roles), viewer.id, guild.owner_id, link.guildId, memberRoles) & p.MANAGE_GUILD) !== 0n
    if (!canManageGuild) {
      const settings = await readCommunitySettings(config, link.guildId)
      const staffRole = settings?.tickets.staffRoleId
      const isTicketStaff = staffRole && memberRoles.includes(staffRole)
      if (!isTicketStaff && (!settings || !managerModules(settings.staff, memberRoles).includes('tickets'))) return missing()
    }
    const transcript = parseTranscript(await readTranscript(config, link.guildId, link.ticketId))
    if (!transcript) return missing()
    await audit(config, link.guildId, typeof guild.name === 'string' ? guild.name : '', viewer.id, 'ticket.transcript_viewed',
      { ticketId: link.ticketId, targetId: transcript.ownerId })
    if (request.headers.get('accept')?.includes('text/html'))
      return new Response(transcriptText(transcript), { headers: { ...headers, 'Content-Type': 'text/plain; charset=utf-8' } })
    return Response.json(transcript, { headers })
  } catch (error) {
    if (discordFailure(error)?.kind === 'session') return signIn()
    return Response.json({ error: 'Could not load the transcript. Try again.' }, { status: 502, headers })
  }
}

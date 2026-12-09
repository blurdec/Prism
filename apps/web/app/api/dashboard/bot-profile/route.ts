import type { NextRequest } from 'next/server'
import { createSettingsRateLimiter } from '@/lib/dashboard/settings-request'
import { maxProfileRequestBytes, parseBotProfileChange } from '@/lib/dashboard/bot-profile'
import { readBotNameStyle, sameBotNameStyle } from '@/lib/dashboard/bot-name-style'
import { permissionBits as p } from '@/lib/discord/permissions'
import { discordFetch, discordRead } from '@/lib/notifications/discord'
import { isRecord } from '@/lib/notifications/template'
import { authorize, fail, has, json, readGuildContext } from '@/lib/safety/request'
import { discordFailureResponse } from '@/lib/dashboard/discord'

export const runtime = 'nodejs'

const reads = createSettingsRateLimiter(20, 60_000, 1024)
const writes = createSettingsRateLimiter(6, 60_000, 1024)
const invalid = 'Use a nickname of up to 32 characters, a bio of up to 190 characters, one PNG or JPEG up to 1 MB, or a supported name style.'

function publicProfile(member: Record<string, unknown>, canChangeNickname: boolean, submittedBio?: string | null) {
  return {
    nick: typeof member.nick === 'string' ? member.nick : '',
    bio: typeof member.bio === 'string' ? member.bio : member.bio === null ? '' : submittedBio === undefined ? null : submittedBio ?? '',
    nameStyle: readBotNameStyle(member.display_name_styles),
    hasAvatar: typeof member.avatar === 'string',
    hasBanner: typeof member.banner === 'string',
    canChangeNickname,
  }
}

export async function GET(request: NextRequest) {
  const auth = await authorize(request, false, reads)
  if (auth instanceof Response) return auth
  const { bot, guildId, viewer } = auth
  try {
    const [context, member] = await Promise.all([
      readGuildContext(bot, guildId, viewer.id),
      discordRead(bot, `/guilds/${guildId}/members/${bot.discordBotId}`, { fresh: true }),
    ])
    if (!context || !isRecord(member)) return fail(403, 'Prism can’t see this server. Add Prism (or re-add it if it was removed), then refresh.')
    if (!context.owner && !has(context.viewerBits, p.MANAGE_GUILD)) return fail(403, 'You need Manage Server in this Discord server.')
    return json(publicProfile(member, has(context.botBits, p.CHANGE_NICKNAME)))
  } catch (error) {
    return discordFailureResponse(error) ?? fail(502, 'Could not load Prism’s server profile from Discord. Try again.')
  }
}

export async function POST(request: NextRequest) {
  const auth = await authorize(request, true, writes, maxProfileRequestBytes, changes => parseBotProfileChange(changes) ? null : invalid)
  if (auth instanceof Response) return auth
  const changes = parseBotProfileChange(auth.changes)
  if (!changes) return fail(400, invalid)
  const { bot, guildId, viewer } = auth
  try {
    const context = await readGuildContext(bot, guildId, viewer.id)
    if (!context) return fail(403, 'Prism can’t see this server. Add Prism (or re-add it if it was removed), then refresh.')
    if (!context.owner && !has(context.viewerBits, p.MANAGE_GUILD)) return fail(403, 'You need Manage Server in this Discord server.')
    const canChangeNickname = has(context.botBits, p.CHANGE_NICKNAME)
    if ('nick' in changes && !canChangeNickname) return fail(403, 'Give Prism Change Nickname in Discord before saving a nickname.')

    const { nameStyle, ...profileChanges } = changes
    const payload = nameStyle === undefined ? profileChanges : {
      display_name_font_id: nameStyle?.fontId ?? null,
      display_name_effect_id: nameStyle?.effectId ?? null,
      display_name_colors: nameStyle?.colors ?? null,
    }

    const response = await discordFetch(bot, `/guilds/${guildId}/members/@me`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', 'X-Audit-Log-Reason': encodeURIComponent('Prism dashboard server profile') },
      body: JSON.stringify(payload),
    })
    if (!response.ok) {
      await response.body?.cancel().catch(() => {})
      const retry = Number(response.headers.get('retry-after'))
      if (response.status === 429) return fail(429, 'Discord is rate-limiting profile changes. Wait a moment and try again.', Number.isFinite(retry) && retry > 0 ? Math.ceil(retry) : undefined)
      if (response.status === 403) return fail(403, nameStyle !== undefined && !canChangeNickname
        ? 'Discord denied this name style. Check whether Prism has Change Nickname in this server.'
        : 'Discord denied this change. Check Prism’s permissions in the server.')
      if (response.status === 400) return fail(400, nameStyle === undefined
        ? 'Discord rejected this profile change. Check the text or try another image.'
        : 'Discord rejected this name style. Try another font, effect or color.')
      return fail(502, 'Discord did not update the profile. Try again.')
    }
    const member: unknown = await response.json()
    if (!isRecord(member)) return fail(502, 'Discord did not confirm the profile change. Reload the profile before retrying.')
    if (nameStyle !== undefined) {
      const current = 'display_name_styles' in member ? member
        : await discordRead(bot, `/guilds/${guildId}/members/${bot.discordBotId}`, { fresh: true })
      const confirmed = isRecord(current) && (nameStyle === null
        ? current.display_name_styles == null
        : sameBotNameStyle(nameStyle, readBotNameStyle(current.display_name_styles)))
      if (!confirmed) return fail(502, 'Discord did not confirm the name style. Reload the profile before retrying.')
    }
    const profile = publicProfile(member, canChangeNickname, changes.bio)
    return json(nameStyle === undefined ? profile : { ...profile, nameStyle })
  } catch {
    return fail(502, 'Could not confirm the profile change with Discord. Reload the profile before retrying.')
  }
}

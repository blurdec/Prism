import { createHash } from 'node:crypto'
import { NextResponse, type NextRequest } from 'next/server'
import { dashboardConfig } from '@/lib/dashboard/config'
import { updateGuildDashboardSettings } from '@/lib/dashboard/database'
import { DiscordRequestError, discordFailure, readDiscordIdentity } from '@/lib/dashboard/discord'
import { cookieName, readSession } from '@/lib/dashboard/session'
import { parseSettingsPatch } from '@/lib/dashboard/settings'
import { readCommunitySettings } from '@/lib/community/database'
import { desiredGuildCommands, syncGuildCommands } from '@/lib/community/commands'
import { createSettingsRateLimiter, readSettingsRequest } from '@/lib/dashboard/settings-request'

export const runtime = 'nodejs'
const responseHeaders = { 'Cache-Control': 'no-store' }
const retryAfterSeconds = createSettingsRateLimiter(20, 60_000, 1024)

const failures = {
  unavailable: { status: 503, th: 'การเชื่อมต่อฐานข้อมูลสำหรับแดชบอร์ดยังไม่พร้อม', en: 'The dashboard database connection is unavailable.' },
  invalid_origin: { status: 403, th: 'ไม่สามารถยืนยันแหล่งที่มาของคำขอ', en: 'The request origin could not be verified.' },
  unauthorized: { status: 401, th: 'กรุณาเข้าสู่ระบบด้วย Discord', en: 'Sign in with Discord to continue.' },
  invalid_content_type: { status: 415, th: 'คำขอต้องเป็น JSON', en: 'The request must be JSON.' },
  request_too_large: { status: 413, th: 'ข้อมูลการตั้งค่ามีขนาดเกินกำหนด', en: 'The settings request is too large.' },
  invalid_request: { status: 400, th: 'ข้อมูลเซิร์ฟเวอร์หรือการตั้งค่าไม่ถูกต้อง', en: 'The server or settings data is invalid.' },
  invalid_settings: { status: 400, th: 'ค่าการตั้งค่าไม่ถูกต้อง', en: 'One or more settings are invalid.' },
  rate_limited: { status: 429, th: 'ส่งคำขอบันทึกบ่อยเกินไป โปรดรอสักครู่แล้วลองอีกครั้ง', en: 'Too many save requests. Wait a moment and try again.' },
  forbidden: { status: 403, th: 'คุณไม่มีสิทธิ์จัดการเซิร์ฟเวอร์นี้', en: 'You do not have permission to manage this server.' },
  session_expired: { status: 401, th: 'เซสชันหมดอายุ กรุณาเข้าสู่ระบบอีกครั้ง', en: 'Your session has expired. Sign in again.' },
  discord_rate_limited: { status: 429, th: 'Discord จำกัดความถี่คำขอชั่วคราว รอสักครู่แล้วลองใหม่', en: 'Discord is limiting requests. Wait a moment and try again.' },
  discord_down: { status: 503, th: 'Discord ไม่ตอบสนองชั่วคราว โปรดลองใหม่อีกครั้ง', en: 'Discord is temporarily unavailable. Try again shortly.' },
  discord_unavailable: { status: 503, th: 'ตรวจสอบสิทธิ์กับ Discord ไม่สำเร็จ โปรดลองอีกครั้ง', en: 'Could not verify permissions with Discord. Try again.' },
  guild_not_found: { status: 404, th: 'ยังไม่มีข้อมูลของเซิร์ฟเวอร์นี้ใน Prism', en: 'Prism does not have data for this server yet.' },
  save_failed: { status: 503, th: 'บันทึกการตั้งค่าไม่สำเร็จ โปรดลองอีกครั้ง', en: 'Could not save the settings. Try again.' },
} as const

export async function PATCH(request: NextRequest) {
  const locale = 'en'
  const failure = (code: keyof typeof failures, extraHeaders?: Record<string, string>) => {
    const issue = failures[code]
    return NextResponse.json({ code, error: issue[locale] }, {
      status: issue.status,
      headers: { ...responseHeaders, 'Content-Language': locale, ...extraHeaders },
    })
  }

  const config = dashboardConfig()
  if (!config) return failure('unavailable')
  if (request.nextUrl.origin !== config.origin || request.headers.get('origin') !== config.origin) return failure('invalid_origin')

  const session = readSession(config, request.cookies.get(cookieName(config, 'session'))?.value)
  if (!session) return failure('unauthorized')
  if (request.headers.get('content-type')?.split(';', 1)[0]?.trim().toLowerCase() !== 'application/json') {
    return failure('invalid_content_type')
  }

  // Limit calls before any Discord or database work, without keeping access tokens in memory.
  const wait = retryAfterSeconds(createHash('sha256').update(session.accessToken).digest('hex'))
  if (wait !== null) return failure('rate_limited', { 'Retry-After': String(wait) })

  const parsed = await readSettingsRequest(request)
  if ('error' in parsed) return failure(parsed.error)
  const { guildId, changes: input } = parsed.body
  const changes = parseSettingsPatch(input)
  if (!changes) return failure('invalid_settings')

  let userId: string
  let guildName: string
  try {
    const { viewer, guilds } = await readDiscordIdentity(session.accessToken)
    const guild = guilds.find(item => item.id === guildId)
    if (!guild) return failure('forbidden')
    userId = viewer.id
    guildName = guild.name
  } catch (error) {
    if (error instanceof DiscordRequestError && error.status === 401) return failure('session_expired')
    const discord = discordFailure(error)
    if (discord?.kind === 'rate-limited') return failure('discord_rate_limited', discord.retryAfter ? { 'Retry-After': String(discord.retryAfter) } : undefined)
    if (discord?.kind === 'unavailable') return failure('discord_down')
    return failure('discord_unavailable')
  }

  try {
    const settings = await updateGuildDashboardSettings(config, guildId, guildName, userId, changes)
    if (!settings) return failure('guild_not_found')
    // Turning Music on or off adds or removes /music in the server. Settings are saved either way.
    let notice: string | null = null
    if ('musicEnabled' in changes) notice = await syncMusicCommand(config, guildId)
    return NextResponse.json({ settings, ...(notice ? { notice } : {}) }, { headers: responseHeaders })
  } catch {
    return failure('save_failed')
  }
}

async function syncMusicCommand(config: NonNullable<ReturnType<typeof dashboardConfig>>, guildId: string) {
  const discordBotToken = process.env.DISCORD_BOT_TOKEN?.trim()
  if (!discordBotToken) return 'Saved, but Prism could not update /music because the bot token is not configured.'
  try {
    const stored = await readCommunitySettings(config, guildId)
    if (!stored) return 'Saved, but Prism could not read this server’s settings to update /music. Save again to retry.'
    return await syncGuildCommands({ discordBotId: config.clientId, discordBotToken }, guildId, desiredGuildCommands(stored))
  } catch {
    return 'Saved, but Prism could not update /music in Discord. Save again to retry.'
  }
}

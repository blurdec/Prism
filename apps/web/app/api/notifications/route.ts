import { createHash } from 'node:crypto'
import { NextResponse, type NextRequest } from 'next/server'
import { dashboardConfig } from '@/lib/dashboard/config'
import { DiscordRequestError, readDiscordIdentity } from '@/lib/dashboard/discord'
import { cookieName, readSession } from '@/lib/dashboard/session'
import { createSettingsRateLimiter } from '@/lib/dashboard/settings-request'
import { notificationBaseConfig, notificationConfig } from '@/lib/notifications/config'
import { readNotificationRule, saveNotificationRule } from '@/lib/notifications/database'
import { readExternalRule, saveExternalRule } from '@/lib/notifications/external-database'
import { notificationPlatforms, parseExternalRule, type ExternalRule, type NotificationPlatform } from '@/lib/notifications/platforms'
import { canUseNotificationChannel } from '@/lib/notifications/discord'
import { NotificationBodyError, notificationRequestBytes, parseJsonBytes } from '@/lib/notifications/request-body'
import { isRecord, parseNotificationRuleInput, type NotificationRuleInput } from '@/lib/notifications/template'
import { ensureTwitchSubscription, findBroadcaster } from '@/lib/notifications/twitch'
import { isSnowflake } from '@/types/discord'

export const runtime = 'nodejs'
export const maxDuration = 30
const responseHeaders = { 'Cache-Control': 'no-store' }
const throttleRead = createSettingsRateLimiter(30, 60_000, 1_024)
const throttleWrite = createSettingsRateLimiter(8, 60_000, 1_024)

const failures = {
  unavailable: { status: 503, th: 'ยังไม่ได้เชื่อมต่อระบบแจ้งเตือนไลฟ์', en: 'Live notifications are not configured.' },
  invalid_origin: { status: 403, th: 'ไม่สามารถยืนยันแหล่งที่มาของคำขอ', en: 'The request origin could not be verified.' },
  unauthorized: { status: 401, th: 'กรุณาเข้าสู่ระบบด้วยบัญชี Discord', en: 'Sign in with your Discord account.' },
  forbidden: { status: 403, th: 'บัญชีนี้ไม่มีสิทธิ์จัดการเซิร์ฟเวอร์นี้', en: 'This account cannot manage this server.' },
  invalid_request: { status: 400, th: 'ข้อมูลแจ้งเตือนไม่ถูกต้อง', en: 'The notification settings are invalid.' },
  invalid_content_type: { status: 415, th: 'คำขอต้องเป็น JSON', en: 'The request must be JSON.' },
  request_too_large: { status: 413, th: 'ข้อมูลแจ้งเตือนยาวเกินกำหนด', en: 'The notification request is too large.' },
  rate_limited: { status: 429, th: 'ส่งคำขอบ่อยเกินไป รอสักครู่แล้วลองอีกครั้ง', en: 'Too many requests. Wait a moment and try again.' },
  invalid_channel: { status: 400, th: 'เลือกห้องข้อความที่คุณและ Prism มีสิทธิ์ใช้งาน', en: 'Choose a text channel that you and Prism can use.' },
  twitch_user_not_found: { status: 404, th: 'ไม่พบช่อง Twitch นี้', en: 'That Twitch channel was not found.' },
  upstream_failed: { status: 503, th: 'เชื่อมต่อบริการแจ้งเตือนไม่สำเร็จ ลองอีกครั้ง', en: 'Could not connect to the notification services. Try again.' },
} as const

function handleFailure() {
  const locale = 'en'
  return (code: keyof typeof failures, retryAfter?: number) => {
    const issue = failures[code]
    return NextResponse.json({ code, error: issue[locale] }, {
      status: issue.status,
      headers: {
        ...responseHeaders, 'Content-Language': locale,
        ...(retryAfter !== undefined && { 'Retry-After': String(retryAfter) }),
      },
    })
  }
}

async function handle(request: NextRequest, write: boolean) {
  const fail = handleFailure()
  const dashboard = dashboardConfig()
  const base = notificationBaseConfig()
  if (!dashboard || !base) return fail('unavailable')
  if (request.nextUrl.origin !== dashboard.origin
    || (write && request.headers.get('origin') !== dashboard.origin)) return fail('invalid_origin')

  const session = readSession(dashboard, request.cookies.get(cookieName(dashboard, 'session'))?.value)
  if (!session) return fail('unauthorized')

  const limiter = write ? throttleWrite : throttleRead
  const retryAfter = limiter(createHash('sha256').update(session.accessToken).digest('hex'))
  if (retryAfter !== null) return fail('rate_limited', retryAfter)

  let rule: NotificationRuleInput | ExternalRule | null = null
  if (write) {
    if (request.headers.get('content-type')?.split(';', 1)[0]?.trim().toLowerCase() !== 'application/json') return fail('invalid_content_type')
    try {
      const body = parseJsonBytes(await notificationRequestBytes(request, 48 * 1024))
      rule = isRecord(body) && 'platform' in body ? parseExternalRule(body) : parseNotificationRuleInput(body)
    } catch (error) {
      return fail(error instanceof NotificationBodyError && error.status === 413 ? 'request_too_large' : 'invalid_request')
    }
    if (!rule) return fail('invalid_request')
  }

  const guildId = rule?.guildId ?? request.nextUrl.searchParams.get('guildId')
  if (!isSnowflake(guildId) || (!write && request.nextUrl.searchParams.getAll('guildId').length !== 1)) return fail('invalid_request')

  const requested = request.nextUrl.searchParams.getAll('platform')
  if (requested.length > 1 || (requested.length && !notificationPlatforms.some(platform => platform === requested[0]))) {
    return fail('invalid_request')
  }
  const platform = (rule ? ('platform' in rule ? rule.platform : 'twitch') : requested[0] ?? 'twitch') as NotificationPlatform
  const config = notificationConfig(base)
  const providerReady = {
    twitch: !!config,
    youtube: !!base.youtubeApiKey && base.schedulerConfigured,
    tiktok: !!base.tiktokRelaySecret,
  }[platform]

  try {
    const { viewer, guilds } = await readDiscordIdentity(session.accessToken)
    if (!guilds.some(guild => guild.id === guildId)) return fail('forbidden')

    if (platform !== 'twitch') {
      const stored = await readExternalRule(base, guildId, platform)
      if (!rule) return NextResponse.json({ rule: stored, providerReady }, { headers: responseHeaders })
      if (!('platform' in rule)) return fail('invalid_request')
      if (rule.enabled && !providerReady) return fail('unavailable')

      const canPause = !rule.enabled && stored?.channelId === rule.channelId && stored.source === rule.source
      if (!canPause && !await canUseNotificationChannel(
        base, guildId, rule.channelId, viewer.id, !!(rule.template.title.trim() || rule.template.description.trim()),
      )) return fail('invalid_channel')

      const saved = await saveExternalRule(base, rule)
      return NextResponse.json({ rule: saved, providerReady }, { headers: responseHeaders })
    }

    const stored = await readNotificationRule(base, guildId)
    if (!rule) return NextResponse.json({ rule: stored, providerReady }, { headers: responseHeaders })
    if ('platform' in rule) return fail('invalid_request')
    if (rule.enabled && !config) return fail('unavailable')
    // A moderator must still be able to pause an existing rule if the destination was removed.
    const keepingDisabledDestination = !rule.enabled && stored?.channelId === rule.channelId && stored.twitchLogin === rule.twitchLogin
    if (!keepingDisabledDestination && !await canUseNotificationChannel(
      base, guildId, rule.channelId, viewer.id, !!(rule.template.title.trim() || rule.template.description.trim()),
    )) return fail('invalid_channel')

    if (!config) {
      if (!keepingDisabledDestination) return fail('unavailable')
      const saved = await saveNotificationRule(base, rule, stored.broadcasterId, null)
      return NextResponse.json({ rule: saved, providerReady }, { headers: responseHeaders })
    }
    const broadcaster = keepingDisabledDestination
      ? { id: stored.broadcasterId, login: stored.twitchLogin }
      : await findBroadcaster(config, rule.twitchLogin)
    if (!broadcaster) return fail('twitch_user_not_found')
    const subscription = rule.enabled ? await ensureTwitchSubscription(config, broadcaster.id) : null
    const saved = await saveNotificationRule(base, rule, broadcaster.id, subscription)
    return NextResponse.json({ rule: saved, providerReady }, { headers: responseHeaders })
  } catch (error) {
    if (error instanceof DiscordRequestError && error.status === 401) return fail('unauthorized')
    return fail('upstream_failed')
  }
}

export function GET(request: NextRequest) {
  return handle(request, false)
}

export function PUT(request: NextRequest) {
  return handle(request, true)
}

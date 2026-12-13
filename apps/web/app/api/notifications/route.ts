import { createHash } from 'node:crypto'
import { NextResponse, type NextRequest } from 'next/server'
import { recordAudit } from '@/lib/safety/database'
import { dashboardConfig } from '@/lib/dashboard/config'
import { DiscordRequestError, discordFailure, readDiscordIdentity } from '@/lib/dashboard/discord'
import { cookieName, readSession } from '@/lib/dashboard/session'
import { createSettingsRateLimiter } from '@/lib/dashboard/settings-request'
import { notificationBaseConfig, notificationConfig } from '@/lib/notifications/config'
import { deleteNotificationRule, notificationDatabase, readNotificationRules, saveNotificationRule } from '@/lib/notifications/database'
import { deleteExternalRule, readExternalRules, saveExternalRule, UploadsUnavailableError } from '@/lib/notifications/external-database'
import { notificationPlatforms, parseExternalRule, sourceId, type ExternalRule, type NotificationPlatform } from '@/lib/notifications/platforms'
import { limitsFor, noPremium } from '@/lib/premium/plans'
import { premiumWith } from '@/lib/premium/server'
import { readLatestDeliveries } from '@/lib/notifications/delivery-history'
import { canUseNotificationChannel, discordFetch, discordNotificationPayload, listMessageChannels } from '@/lib/notifications/discord'
import { labelTestPayload, testAlertVariables } from '@/lib/notifications/test-alert'
import { NotificationBodyError, notificationRequestBytes, parseJsonBytes } from '@/lib/notifications/request-body'
import { isRecord, isTwitchLogin, parseNotificationRuleInput, type NotificationRuleInput } from '@/lib/notifications/template'
import { ensureTwitchSubscription, findBroadcaster } from '@/lib/notifications/twitch'
import { isSnowflake } from '@/types/discord'

export const runtime = 'nodejs'
export const maxDuration = 30
const responseHeaders = { 'Cache-Control': 'no-store' }
const throttleRead = createSettingsRateLimiter(30, 60_000, 1_024)
const throttleWrite = createSettingsRateLimiter(8, 60_000, 1_024)
const throttleTest = createSettingsRateLimiter(3, 60_000, 1_024)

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
  account_exists: { status: 409, th: 'มีบัญชีนี้อยู่แล้ว', en: 'This account is already configured.' },
  uploads_unavailable: { status: 503, th: 'แจ้งเตือนคลิปใหม่ต้องรอเจ้าของ apply migration 20261205000700 ก่อน', en: 'Upload alerts need migration 20261205000700 applied first.' },
  account_limit: { status: 409, th: 'ถึงจำนวนบัญชีสูงสุดของแพลตฟอร์มแล้ว', en: 'This platform has reached its account limit.' },
  not_found: { status: 404, th: 'ยังไม่ได้บันทึกบัญชีนี้', en: 'Save this account before sending a test.' },
  test_failed: { status: 502, th: 'Discord ไม่รับข้อความทดสอบ ตรวจสิทธิ์ของ Prism ในห้องนั้น', en: 'Discord did not accept the test message. Check Prism’s permissions in that channel.' },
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

async function handle(request: NextRequest, operation: 'read' | 'save' | 'delete' | 'test') {
  const fail = handleFailure()
  const dashboard = dashboardConfig()
  const base = notificationBaseConfig()
  if (!dashboard || !base) return fail('unavailable')
  if (request.nextUrl.origin !== dashboard.origin
    || (operation !== 'read' && request.headers.get('origin') !== dashboard.origin)) return fail('invalid_origin')

  const session = readSession(dashboard, request.cookies.get(cookieName(dashboard, 'session'))?.value)
  if (!session) return fail('unauthorized')

  const limiter = operation === 'read' ? throttleRead : operation === 'test' ? throttleTest : throttleWrite
  const retryAfter = limiter(createHash('sha256').update(session.accessToken).digest('hex'))
  if (retryAfter !== null) return fail('rate_limited', retryAfter)

  let rule: NotificationRuleInput | ExternalRule | null = null
  if (operation === 'save') {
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
  if (!isSnowflake(guildId) || (!rule && request.nextUrl.searchParams.getAll('guildId').length !== 1)) return fail('invalid_request')

  const requested = request.nextUrl.searchParams.getAll('platform')
  if (requested.length > 1 || (requested.length && !notificationPlatforms.some(platform => platform === requested[0]))) {
    return fail('invalid_request')
  }
  const platform = (rule ? ('platform' in rule ? rule.platform : 'twitch') : requested[0] ?? 'twitch') as NotificationPlatform
  const createOnly = operation === 'save' && request.nextUrl.searchParams.get('create') === 'true'
  const sourceParameter = request.nextUrl.searchParams.get('source')
  const deleteSource = operation === 'delete' && request.nextUrl.searchParams.getAll('source').length === 1
    ? platform === 'twitch' ? (isTwitchLogin(sourceParameter) ? sourceParameter.toLowerCase() : null) : sourceId(platform, sourceParameter)
    : null
  if (operation === 'delete' && (!deleteSource || requested.length !== 1)) return fail('invalid_request')
  const testSource = operation === 'test' && requested.length === 1 && request.nextUrl.searchParams.getAll('source').length === 1
    ? platform === 'twitch' ? (isTwitchLogin(sourceParameter) ? sourceParameter.toLowerCase() : null) : sourceId(platform, sourceParameter)
    : null
  if (operation === 'test' && !testSource) return fail('invalid_request')
  const config = notificationConfig(base)
  const providerReady = {
    twitch: !!config,
    youtube: !!base.youtubeApiKey && base.schedulerConfigured,
    tiktok: !!base.tiktokRelaySecret,
    rss: base.schedulerConfigured,
  }[platform]

  try {
    const { viewer, guilds } = await readDiscordIdentity(session.accessToken)
    if (!guilds.some(guild => guild.id === guildId)) return fail('forbidden')

    if (deleteSource) {
      if (platform === 'twitch') await deleteNotificationRule(base, guildId, deleteSource)
      else await deleteExternalRule(base, guildId, platform, deleteSource)
      return new Response(null, { status: 204, headers: responseHeaders })
    }

    if (testSource) {
      // Sends the saved template once with made-up stream details, labelled [TEST], to the account's own channel.
      const rules = platform === 'twitch'
        ? (await readNotificationRules(base, guildId)).map(item => ({ source: item.twitchLogin, channelId: item.channelId, template: item.template }))
        : await readExternalRules(base, guildId, platform)
      const stored = rules.find(item => item.source === testSource)
      if (!stored) return fail('not_found')
      const destinations = request.nextUrl.searchParams.getAll('channelId')
      if (destinations.length !== 1 || destinations[0] !== stored.channelId) return fail('invalid_channel')
      const embeds = !!(stored.template.title.trim() || stored.template.description.trim())
      if (!await canUseNotificationChannel(base, guildId, stored.channelId, viewer.id, embeds)) return fail('invalid_channel')
      // Same nonce within a minute, so a double click posts one message.
      const nonce = createHash('sha256').update(`test:${guildId}:${platform}:${testSource}:${stored.channelId}:${Math.floor(Date.now() / 60_000)}`).digest('hex').slice(0, 24)
      const payload = discordNotificationPayload(stored.template, testAlertVariables(platform, testSource), nonce)
      if (!payload) return fail('invalid_request')
      const sent = await discordFetch(base, `/channels/${stored.channelId}/messages`, {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(labelTestPayload(payload)),
      })
      await sent.body?.cancel().catch(() => {})
      if (dashboard) await recordAudit(dashboard, guildId, guilds.find(item => item.id === guildId)!.name, {
        actorId: viewer.id, eventType: sent.ok ? 'notification.test_sent' : 'notification.test_failed', details: { platform, channelId: stored.channelId },
      }).catch(() => console.warn('Could not record alert test.'))
      if (sent.status === 429) return fail('rate_limited', Number(sent.headers.get('retry-after') ?? '30') || 30)
      if (!sent.ok) return fail('test_failed')
      return NextResponse.json({ sent: true, channelId: stored.channelId }, { headers: responseHeaders })
    }

    const accountLimit = limitsFor((await premiumWith(notificationDatabase(base), guildId).catch(() => noPremium)).active).liveAlerts
    if (operation === 'read') {
      const channelsRequest = listMessageChannels(base, guildId, viewer.id).catch(() => null)
      const rules = await (platform === 'twitch' ? readNotificationRules(base, guildId) : readExternalRules(base, guildId, platform))
      const [channels, deliveries] = await Promise.all([channelsRequest, readLatestDeliveries(base, guildId, platform).catch(() => null)])
      return NextResponse.json({ rules, rule: rules[0] ?? null, providerReady, channels, deliveries, accountLimit }, { headers: responseHeaders })
    }

    if (platform !== 'twitch') {
      const rules = await readExternalRules(base, guildId, platform)
      if (!rule || !('platform' in rule)) return fail('invalid_request')
      const stored = rules.find(item => item.source === rule.source)
      if (createOnly && stored) return fail('account_exists')
      if (!stored && rules.length >= accountLimit) return fail('account_limit')
      if (rule.enabled && !providerReady) return fail('unavailable')

      const canPause = !rule.enabled && stored?.channelId === rule.channelId
      if (!canPause && !await canUseNotificationChannel(
        base, guildId, rule.channelId, viewer.id, !!(rule.template.title.trim() || rule.template.description.trim()),
      )) return fail('invalid_channel')

      const saved = await saveExternalRule(base, rule, createOnly).catch(error => {
        if (error instanceof UploadsUnavailableError) return 'uploads' as const
        throw error
      })
      if (saved === 'uploads') return fail('uploads_unavailable')
      if (!saved) return fail('account_exists')
      return NextResponse.json({ rule: saved, providerReady }, { headers: responseHeaders })
    }

    const rules = await readNotificationRules(base, guildId)
    if (!rule || 'platform' in rule) return fail('invalid_request')
    const stored = rules.find(item => item.twitchLogin === rule.twitchLogin)
    if (createOnly && stored) return fail('account_exists')
    if (!stored && rules.length >= accountLimit) return fail('account_limit')
    if (rule.enabled && !config) return fail('unavailable')
    // Allow pausing an existing account even when its destination was removed.
    const keepingDisabledDestination = !rule.enabled && stored?.channelId === rule.channelId
    if (!keepingDisabledDestination && !await canUseNotificationChannel(
      base, guildId, rule.channelId, viewer.id, !!(rule.template.title.trim() || rule.template.description.trim()),
    )) return fail('invalid_channel')

    const broadcaster = keepingDisabledDestination
      ? { id: stored.broadcasterId, login: stored.twitchLogin }
      : config ? await findBroadcaster(config, rule.twitchLogin) : null
    if (!broadcaster) return fail(config ? 'twitch_user_not_found' : 'unavailable')
    if (rules.some(item => item.broadcasterId === broadcaster.id && item.twitchLogin !== broadcaster.login)) return fail('account_exists')
    const subscription = rule.enabled && config ? await ensureTwitchSubscription(config, broadcaster.id) : null
    const saved = await saveNotificationRule(base, { ...rule, twitchLogin: broadcaster.login }, broadcaster.id, subscription, createOnly)
    if (!saved) return fail('account_exists')
    return NextResponse.json({ rule: saved, providerReady }, { headers: responseHeaders })
  } catch (error) {
    if (error instanceof DiscordRequestError && error.status === 401) return fail('unauthorized')
    if (discordFailure(error)?.kind === 'rate-limited') return fail('rate_limited', (error as DiscordRequestError).retryAfter ?? undefined)
    if (isRecord(error) && error.code === 'PZ001') return fail('account_limit')
    if (isRecord(error) && error.code === '23505') return fail('account_exists')
    return fail('upstream_failed')
  }
}

export function GET(request: NextRequest) {
  return handle(request, 'read')
}

export function PUT(request: NextRequest) {
  return handle(request, 'save')
}

export function DELETE(request: NextRequest) {
  return handle(request, 'delete')
}

// Test a live alert: POST /api/notifications?guildId=…&platform=…&source=…
export function POST(request: NextRequest) {
  return handle(request, 'test')
}

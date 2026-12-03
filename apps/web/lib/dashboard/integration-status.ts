import 'server-only'
import { notificationBaseConfig, notificationConfig } from '@/lib/notifications/config'

export function memberRelayConfigured() {
  return (process.env.PRISM_MEMBER_EVENTS_TOKEN?.trim().length ?? 0) >= 32
}

export function liveAlertProviders() {
  const notifications = notificationBaseConfig()
  return [
    { name: 'Twitch', configured: !!notificationConfig(notifications) },
    { name: 'YouTube', configured: !!(notifications?.youtubeApiKey && notifications.schedulerConfigured) },
    { name: 'TikTok', configured: !!notifications?.tiktokRelaySecret },
  ]
}

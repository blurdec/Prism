import 'server-only'
import { notificationConfig, type NotificationBaseConfig } from './config'
import { drainTwitchDeliveries } from './delivery'
import { retireTwitchDeliveries } from './database'
import { retireExternalDeliveries } from './external-database'
import { drainExternalDeliveries } from './external-delivery'
import { pollRssFeeds } from './rss'
import { pollYouTubeLives } from './youtube'

/**
 * One pass of the live-alert queue: retries due Twitch deliveries, polls one due YouTube channel (quota-limited in
 * claimYoutubeSource) and up to three due RSS feeds, sends queued YouTube/TikTok alerts and removes expired rows. Called by the cron route and by
 * the Member Worker's once-a-minute tick, so retries and YouTube work without a separate scheduler.
 */
export async function drainNotifications(base: NotificationBaseConfig) {
  const twitch = notificationConfig(base)
  const [twitchResult, pollResult, feedResult] = await Promise.allSettled([
    twitch ? drainTwitchDeliveries(twitch, 8).then(async processed => { await retireTwitchDeliveries(twitch); return processed }) : 0,
    pollYouTubeLives(base),
    pollRssFeeds(base),
  ])
  const external = await drainExternalDeliveries(base)
  await retireExternalDeliveries(base)
  if (twitchResult.status === 'rejected' || pollResult.status === 'rejected' || feedResult.status === 'rejected') throw new Error('Live alert drain was incomplete')
  return twitchResult.value + external
}

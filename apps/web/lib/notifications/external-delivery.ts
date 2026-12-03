import 'server-only'
import type { NotificationBaseConfig } from './config'
import { sendDiscordNotification } from './discord'
import { claimExternalDeliveries, finishExternalDelivery } from './external-database'
import { liveUrl, platformNames } from './platforms'

export async function drainExternalDeliveries(config: NotificationBaseConfig, limit = 8) {
  const deliveries = await claimExternalDeliveries(config, limit)
  const results = await Promise.allSettled(deliveries.map(async delivery => {
    const result = delivery.template ? await sendDiscordNotification(config, delivery, delivery.template, {
      streamer: delivery.streamer, twitchLogin: '', account: delivery.source, platform: platformNames[delivery.platform],
      url: liveUrl(delivery), title: delivery.title, game: '',
    }, `${delivery.platform}:${delivery.source}`) : { state: 'failed' as const }
    await finishExternalDelivery(config, delivery, result)
  }))
  return results.filter(result => result.status === 'fulfilled').length
}

import 'server-only'
import type { NotificationBaseConfig } from './config'
import { sendDiscordNotification } from './discord'
import { claimExternalDeliveries, finishExternalDelivery } from './external-database'
import { liveUrl, platformNames, uploadPrefix } from './platforms'
import type { NotificationTemplate } from './template'

// Upload alerts use a fixed message (Thai first, English second) and the account's embed colour.
export function uploadTemplate(color: string): NotificationTemplate {
  return { content: '{streamer} อัปโหลดวิดีโอใหม่ · New video', title: '{title}', description: '{url}', color }
}

export async function drainExternalDeliveries(config: NotificationBaseConfig, limit = 8) {
  const deliveries = await claimExternalDeliveries(config, limit)
  const results = await Promise.allSettled(deliveries.map(async delivery => {
    const template = delivery.template && delivery.streamId.startsWith(uploadPrefix) ? uploadTemplate(delivery.template.color) : delivery.template
    const result = template ? await sendDiscordNotification(config, delivery, template, {
      streamer: delivery.streamer, twitchLogin: '', account: delivery.source, platform: platformNames[delivery.platform],
      url: liveUrl(delivery), title: delivery.title, game: '',
    }, `${delivery.platform}:${delivery.source}`) : { state: 'failed' as const }
    await finishExternalDelivery(config, delivery, result)
  }))
  return results.filter(result => result.status === 'fulfilled').length
}

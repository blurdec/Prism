import 'server-only'
import type { NotificationConfig } from './config'
import { claimTwitchDeliveries, finishTwitchDelivery, readDeliveryTemplate, type TwitchDelivery } from './database'
import { sendDiscordNotification } from './discord'
import { readStreamDetails } from './twitch'

async function deliver(config: NotificationConfig, delivery: TwitchDelivery) {
  const template = await readDeliveryTemplate(config, delivery)
  if (!template) {
    await finishTwitchDelivery(config, delivery, { state: 'failed' })
    return
  }

  const source = template.content + '\n' + template.title + '\n' + template.description
  // Notification payloads lack stream title and game. Fetch them only for templates that use them.
  const details = /\{(?:title|game)\}/.test(source)
    ? await readStreamDetails(config, delivery.broadcasterId, delivery.streamId).catch(() => null) : null

  const result = await sendDiscordNotification(config, delivery, template, {
    streamer: delivery.broadcasterName,
    twitchLogin: delivery.broadcasterLogin,
    url: 'https://www.twitch.tv/' + delivery.broadcasterLogin,
    title: details?.title ?? '',
    game: details?.game ?? '',
  })
  await finishTwitchDelivery(config, delivery, result)
}

export async function drainTwitchDeliveries(config: NotificationConfig, limit = 4) {
  const batch = await claimTwitchDeliveries(config, limit)
  const outcomes = await Promise.allSettled(batch.map(delivery => deliver(config, delivery)))
  return outcomes.filter(outcome => outcome.status === 'fulfilled').length
}

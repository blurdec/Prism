import 'server-only'
import type { NotificationBaseConfig } from './config'
import { notificationDatabase } from './database'
import { enqueueExternalEvent } from './external-database'
import { feedUrl } from './platforms'
import { latestItem, newFeedItems, parseFeed } from './rss-parse'

const maxBytes = 1_000_000

/** Fetches a feed, following up to three redirects and checking each address again. */
async function fetchFeed(source: string) {
  let address = source
  for (let hop = 0; hop < 4; hop++) {
    const response = await fetch(address, {
      redirect: 'manual', cache: 'no-store', signal: AbortSignal.timeout(5_000),
      headers: { accept: 'application/rss+xml, application/atom+xml, application/xml, text/xml;q=0.9', 'user-agent': 'PrismBot/1.0 (RSS alerts)' },
    })
    if (response.status >= 300 && response.status < 400) {
      const next = feedUrl(new URL(response.headers.get('location') ?? '', address).toString())
      await response.body?.cancel()
      if (!next) return null
      address = next
      continue
    }
    if (!response.ok || !response.body) { await response.body?.cancel(); return null }
    if (Number(response.headers.get('content-length') ?? 0) > maxBytes) { await response.body.cancel(); return null }
    const reader = response.body.getReader()
    const chunks: Uint8Array[] = []
    let size = 0
    for (;;) {
      const { done, value } = await reader.read()
      if (done) break
      size += value.byteLength
      if (size > maxBytes) { await reader.cancel(); return null }
      chunks.push(value)
    }
    return { xml: Buffer.concat(chunks).toString('utf8'), address }
  }
  return null
}

/** Checks up to three due feeds (each every 10 minutes) and queues alerts for new items. */
export async function pollRssFeeds(config: NotificationBaseConfig, now = Date.now()) {
  const sql = notificationDatabase(config)
  const due = await sql<{ source: string; seenUntil: Date | null }[]>`
    with due as (
      select f.source from prism_notifications.feed_sources f
      where f.next_check_at <= now() and exists (
        select 1 from prism_notifications.external_rules r where r.platform = 'rss' and r.source = f.source and r.enabled
      )
      order by f.next_check_at, f.source limit 3 for update of f skip locked
    )
    update prism_notifications.feed_sources f set next_check_at = now() + interval '10 minutes'
    from due where f.source = due.source returning f.source, f.seen_until as "seenUntil"
  `
  let queued = 0
  for (const { source, seenUntil } of due) {
    const fetched = await fetchFeed(source).catch(() => null)
    const feed = fetched && parseFeed(fetched.xml, fetched.address)
    if (!feed) continue
    const seen = seenUntil ? seenUntil.getTime() : null
    for (const item of newFeedItems(feed, seen, now)) {
      await enqueueExternalEvent(config, { platform: 'rss', source, streamId: item.id, streamer: feed.title, title: item.title, url: item.url })
      queued++
    }
    await sql`update prism_notifications.feed_sources set seen_until = ${new Date(latestItem(feed, seen, now))} where source = ${source}`
  }
  return queued
}

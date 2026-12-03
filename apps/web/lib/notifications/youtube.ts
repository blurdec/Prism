import 'server-only'
import type { NotificationBaseConfig } from './config'
import { claimYoutubeSource, enqueueExternalEvent } from './external-database'
import type { ExternalLiveEvent } from './platforms'
import { isRecord } from './template'

async function youtubeItems(apiKey: string, endpoint: 'search' | 'videos', params: Record<string, string>) {
  const url = new URL('/youtube/v3/' + endpoint, 'https://www.googleapis.com')
  url.search = new URLSearchParams(params).toString()
  const response = await fetch(url, {
    headers: { 'x-goog-api-key': apiKey },
    cache: 'no-store', redirect: 'error', signal: AbortSignal.timeout(5_000),
  })
  if (!response.ok) {
    await response.body?.cancel().catch(() => {})
    throw new Error('YouTube Data API request failed')
  }
  const result: unknown = await response.json()
  if (!isRecord(result) || !Array.isArray(result.items)) throw new Error('Invalid YouTube Data API response')
  return result.items as unknown[]
}

export function parseYouTubeLiveVideo(value: unknown, source: string, now = Date.now()): ExternalLiveEvent | null {
  if (!isRecord(value) || typeof value.id !== 'string' || !/^[A-Za-z0-9_-]{11}$/.test(value.id)
    || !isRecord(value.snippet) || !isRecord(value.liveStreamingDetails)) return null
  const snippet = value.snippet
  const details = value.liveStreamingDetails
  const startedAt = typeof details.actualStartTime === 'string' ? Date.parse(details.actualStartTime) : NaN
  if (snippet.channelId !== source || snippet.liveBroadcastContent !== 'live' || details.actualEndTime !== undefined
    || !Number.isFinite(startedAt) || startedAt > now + 60_000 || startedAt < now - 2 * 60 * 60_000
    || typeof snippet.title !== 'string' || typeof snippet.channelTitle !== 'string') return null
  return { platform: 'youtube', source, streamId: value.id, streamer: snippet.channelTitle.slice(0, 100), title: snippet.title.slice(0, 256) }
}

export async function pollYouTubeLives(config: NotificationBaseConfig) {
  if (!config.youtubeApiKey) return 0
  const source = await claimYoutubeSource(config)
  if (!source) return 0
  const results = await youtubeItems(config.youtubeApiKey, 'search', {
    part: 'snippet', type: 'video', eventType: 'live', channelId: source,
    maxResults: '10', fields: 'items(id/videoId)',
  })
  const ids = [...new Set(results.flatMap(item => isRecord(item) && isRecord(item.id) &&
    typeof item.id.videoId === 'string' && /^[A-Za-z0-9_-]{11}$/.test(item.id.videoId) ? [item.id.videoId] : []))]
  if (!ids.length) return 0

  const videos = await youtubeItems(config.youtubeApiKey, 'videos', {
    part: 'snippet,liveStreamingDetails', id: ids.join(','),
    fields: 'items(id,snippet(channelId,channelTitle,title,liveBroadcastContent),liveStreamingDetails(actualStartTime,actualEndTime))',
  })
  const events = videos.flatMap(video => parseYouTubeLiveVideo(video, source) ?? [])
  await Promise.all(events.map(event => enqueueExternalEvent(config, event)))
  return events.length
}

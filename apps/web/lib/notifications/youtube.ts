import 'server-only'
import type { NotificationBaseConfig } from './config'
import { claimYoutubeSource, enqueueExternalEvent, hasUploadRules } from './external-database'
import { uploadPrefix, type ExternalLiveEvent } from './platforms'
import { isRecord } from './template'

async function youtubeItems(apiKey: string, endpoint: 'search' | 'videos' | 'playlistItems', params: Record<string, string>) {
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

// A finished upload: a normal video (not a stream, premiere or scheduled live) published in the last two hours, so
// turning the switch on never announces the back catalogue.
export function parseYouTubeUpload(value: unknown, source: string, now = Date.now()): ExternalLiveEvent | null {
  if (!isRecord(value) || typeof value.id !== 'string' || !/^[A-Za-z0-9_-]{11}$/.test(value.id) || !isRecord(value.snippet)
    || value.liveStreamingDetails !== undefined) return null
  const snippet = value.snippet
  const publishedAt = typeof snippet.publishedAt === 'string' ? Date.parse(snippet.publishedAt) : NaN
  if (snippet.channelId !== source || snippet.liveBroadcastContent !== 'none' || !Number.isFinite(publishedAt)
    || publishedAt > now + 60_000 || publishedAt < now - 2 * 60 * 60_000
    || typeof snippet.title !== 'string' || typeof snippet.channelTitle !== 'string') return null
  return { platform: 'youtube', source, streamId: uploadPrefix + value.id, streamer: snippet.channelTitle.slice(0, 100), title: snippet.title.slice(0, 256), kind: 'upload' }
}

// The channel's uploads playlist (UU + channel ID) costs one quota unit, against 100 for a search.
async function pollUploads(apiKey: string, config: NotificationBaseConfig, source: string) {
  if (!await hasUploadRules(config, source)) return 0
  const items = await youtubeItems(apiKey, 'playlistItems', {
    part: 'contentDetails', playlistId: 'UU' + source.slice(2), maxResults: '5', fields: 'items(contentDetails(videoId))',
  })
  const ids = [...new Set(items.flatMap(item => isRecord(item) && isRecord(item.contentDetails) && typeof item.contentDetails.videoId === 'string'
    && /^[A-Za-z0-9_-]{11}$/.test(item.contentDetails.videoId) ? [item.contentDetails.videoId] : []))]
  if (!ids.length) return 0
  const videos = await youtubeItems(apiKey, 'videos', {
    part: 'snippet,liveStreamingDetails', id: ids.join(','),
    fields: 'items(id,snippet(channelId,channelTitle,title,liveBroadcastContent,publishedAt),liveStreamingDetails(actualStartTime))',
  })
  const events = videos.flatMap(video => parseYouTubeUpload(video, source) ?? [])
  await Promise.all(events.map(event => enqueueExternalEvent(config, event)))
  return events.length
}

export async function pollYouTubeLives(config: NotificationBaseConfig) {
  if (!config.youtubeApiKey) return 0
  const source = await claimYoutubeSource(config)
  if (!source) return 0
  const uploads = await pollUploads(config.youtubeApiKey, config, source).catch(() => 0)
  return uploads + await pollLives(config.youtubeApiKey, config, source)
}

async function pollLives(apiKey: string, config: NotificationBaseConfig, source: string) {
  const results = await youtubeItems(apiKey, 'search', {
    part: 'snippet', type: 'video', eventType: 'live', channelId: source,
    maxResults: '10', fields: 'items(id/videoId)',
  })
  const ids = [...new Set(results.flatMap(item => isRecord(item) && isRecord(item.id) &&
    typeof item.id.videoId === 'string' && /^[A-Za-z0-9_-]{11}$/.test(item.id.videoId) ? [item.id.videoId] : []))]
  if (!ids.length) return 0

  const videos = await youtubeItems(apiKey, 'videos', {
    part: 'snippet,liveStreamingDetails', id: ids.join(','),
    fields: 'items(id,snippet(channelId,channelTitle,title,liveBroadcastContent),liveStreamingDetails(actualStartTime,actualEndTime))',
  })
  const events = videos.flatMap(video => parseYouTubeLiveVideo(video, source) ?? [])
  await Promise.all(events.map(event => enqueueExternalEvent(config, event)))
  return events.length
}

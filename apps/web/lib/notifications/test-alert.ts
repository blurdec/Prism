import { liveUrl, platformNames, type NotificationPlatform } from './platforms'
import type { NotificationVariables } from './template'

// Made-up stream details for a test alert. The message is labelled so nobody mistakes it for a real stream.
export const testAlertLabel = '[TEST] '

export function testAlertVariables(platform: NotificationPlatform, source: string): NotificationVariables {
  return {
    streamer: source, twitchLogin: platform === 'twitch' ? source : '', account: source, platform: platformNames[platform],
    url: platform === 'twitch' ? 'https://www.twitch.tv/' + source : liveUrl({ platform, source, streamId: 'prism-test-alert' }),
    title: 'Prism test alert (not a live stream)', game: platform === 'twitch' ? 'Just Chatting' : '',
  }
}

/** Puts the test label in front of the message text, or sends the label alone above an embed-only alert. */
export function labelTestPayload<T extends { content?: string; embeds?: unknown[] }>(payload: T): T {
  return { ...payload, content: payload.content ? (testAlertLabel + payload.content).slice(0, 2_000) : testAlertLabel.trim() }
}

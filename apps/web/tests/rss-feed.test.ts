import assert from 'node:assert/strict'
import { test } from 'node:test'
import { feedUrl, liveUrl, parseExternalRule } from '../lib/notifications/platforms'
import { latestItem, newFeedItems, parseFeed } from '../lib/notifications/rss-parse'

const now = Date.parse('2026-12-10T12:00:00Z')
const rss = `<?xml version="1.0"?><rss version="2.0"><channel><title>Prism &amp; Friends</title>
  <item><title><![CDATA[New <b>post</b>]]></title><link>https://example.com/a</link><guid>a-1</guid><pubDate>Thu, 10 Dec 2026 11:30:00 GMT</pubDate></item>
  <item><title>Old post</title><link>https://example.com/old</link><pubDate>Mon, 01 Jan 2024 00:00:00 GMT</pubDate></item>
  <item><title>No date</title><link>https://example.com/nodate</link></item>
  <item><title>Bad link</title><link>javascript:alert(1)</link><pubDate>Thu, 10 Dec 2026 11:40:00 GMT</pubDate></item>
</channel></rss>`
const atom = `<feed xmlns="http://www.w3.org/2005/Atom"><title>Atom Blog</title>
  <entry><title>Entry</title><link rel="self" href="https://example.com/self"/><link href="/posts/1"/><id>tag:1</id><updated>2026-12-10T11:50:00Z</updated></entry>
</feed>`

test('RSS and Atom feeds parse to dated items with safe links', () => {
  const feed = parseFeed(rss, 'https://example.com/feed.xml')!
  assert.equal(feed.title, 'Prism & Friends')
  assert.deepEqual(feed.items.map(item => item.title), ['New post', 'Old post'])
  assert.match(feed.items[0]!.id, /^[A-Za-z0-9_-]{43}$/)
  const entry = parseFeed(atom, 'https://example.com/atom.xml')!.items[0]!
  assert.equal(entry.url, 'https://example.com/posts/1', 'relative alternate link, not rel=self')
  assert.equal(parseFeed('<html></html>', 'https://example.com/'), null)
})

test('only new, recent items are announced, and never on the first check', () => {
  const feed = parseFeed(rss, 'https://example.com/feed.xml')!
  assert.deepEqual(newFeedItems(feed, null, now), [], 'the back catalogue is skipped when a feed is added')
  assert.deepEqual(newFeedItems(feed, now - 60 * 60_000, now).map(item => item.url), ['https://example.com/a'])
  assert.deepEqual(newFeedItems(feed, now - 10 * 60_000, now), [])
  assert.equal(latestItem(feed, null, now), Date.parse('2026-12-10T11:30:00Z'))
})

test('feed links must be public https addresses', () => {
  assert.equal(feedUrl('https://example.com/feed.xml#top'), 'https://example.com/feed.xml')
  for (const bad of ['http://example.com/feed', 'https://localhost/feed', 'https://10.0.0.1/feed', 'https://user:pw@example.com/', 'https://example.com:8443/', 'https://router.lan/rss'])
    assert.equal(feedUrl(bad), null, bad)
  const rule = parseExternalRule({ guildId: '1980000000000000002', platform: 'rss', source: 'https://example.com/feed.xml', channelId: '1980000000000000010', enabled: true, template: { content: '{streamer}', title: '{title}', description: '{url}', color: '#a78bfa' } })
  assert.equal(rule?.source, 'https://example.com/feed.xml')
  assert.equal(liveUrl({ platform: 'rss', source: 'https://example.com/feed.xml', streamId: 'x', url: 'https://example.com/a' }), 'https://example.com/a')
})

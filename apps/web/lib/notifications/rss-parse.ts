import { createHash } from 'node:crypto'

export type FeedItem = { id: string; title: string; url: string; publishedAt: number }
export type Feed = { title: string; items: FeedItem[] }

const entities: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ' }

function decode(text: string) {
  return text.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (match, code: string) => {
    if (code[0] === '#') {
      const point = code[1]?.toLowerCase() === 'x' ? parseInt(code.slice(2), 16) : parseInt(code.slice(1), 10)
      return Number.isInteger(point) && point > 0 && point <= 0x10ffff ? String.fromCodePoint(point) : ''
    }
    return entities[code.toLowerCase()] ?? match
  })
}

/** Text of an element, with CDATA unwrapped, tags removed and entities decoded. */
function text(raw: string | undefined) {
  if (!raw) return ''
  const unwrapped = raw.replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
  return decode(unwrapped.replace(/<[^>]*>/g, ' ')).replace(/\s+/g, ' ').trim()
}

function element(block: string, names: string[]) {
  for (const name of names) {
    const match = block.match(new RegExp(`<${name}(?:\\s[^>]*)?>([\\s\\S]*?)</${name}>`, 'i'))
    if (match) return match[1]
  }
  return undefined
}

function link(block: string) {
  // Atom: <link href="…"/>, preferring rel="alternate" or no rel. RSS: <link>…</link>.
  const atom = [...block.matchAll(/<link\b([^>]*?)\/?>/gi)].map(match => match[1] ?? '')
    .map(attributes => ({ href: attributes.match(/\bhref\s*=\s*["']([^"']+)["']/i)?.[1], rel: attributes.match(/\brel\s*=\s*["']([^"']+)["']/i)?.[1] }))
    .find(entry => entry.href && (!entry.rel || entry.rel === 'alternate'))
  return decode(atom?.href ?? text(element(block, ['link'])))
}

function safeLink(value: string, base: string) {
  try {
    const url = new URL(value, base)
    return (url.protocol === 'https:' || url.protocol === 'http:') && url.toString().length <= 500 ? url.toString() : null
  } catch {
    return null
  }
}

/** Parses RSS 2.0 and Atom without a full XML parser. Items without a link or a date are skipped. */
export function parseFeed(xml: string, base: string): Feed | null {
  if (!/<(rss|feed|rdf:RDF)\b/i.test(xml)) return null
  const blocks = [...xml.matchAll(/<(item|entry)\b[^>]*>([\s\S]*?)<\/\1>/gi)].map(match => match[2] ?? '')
  const head = xml.split(/<(?:item|entry)\b/i)[0] ?? ''
  const items: FeedItem[] = []
  for (const block of blocks.slice(0, 50)) {
    const url = safeLink(link(block), base)
    const published = Date.parse(text(element(block, ['pubDate', 'published', 'updated', 'dc:date'])))
    if (!url || !Number.isFinite(published)) continue
    const key = text(element(block, ['guid', 'id'])) || url
    items.push({
      id: createHash('sha256').update(key).digest('base64url').slice(0, 43),
      title: text(element(block, ['title'])).slice(0, 256) || url.slice(0, 256),
      url,
      publishedAt: published,
    })
  }
  return { title: text(element(head, ['title'])).slice(0, 100) || new URL(base).hostname, items }
}

/** Items newer than what was seen and no older than three hours, oldest first, at most five. */
export function newFeedItems(feed: Feed, seenUntil: number | null, now: number) {
  if (seenUntil === null) return []
  return feed.items
    .filter(item => item.publishedAt > seenUntil && item.publishedAt > now - 3 * 60 * 60_000 && item.publishedAt <= now + 5 * 60_000)
    .sort((a, b) => a.publishedAt - b.publishedAt)
    .slice(-5)
}

export function latestItem(feed: Feed, seenUntil: number | null, now: number) {
  const dates = feed.items.map(item => item.publishedAt).filter(date => date <= now + 5 * 60_000)
  return Math.max(seenUntil ?? 0, ...dates, 0) || now
}

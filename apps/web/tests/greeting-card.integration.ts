import assert from 'node:assert/strict'
import { test } from 'node:test'
import { NextRequest } from 'next/server.js'
import { GET } from '../app/api/cards/greeting/route'
import { cardUrl } from '../lib/greetings/card'

const secret = 'e5'.repeat(32)
process.env.DASHBOARD_SESSION_SECRET = secret
// 1x1 transparent PNG served in place of the Discord CDN avatar.
const pixel = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==', 'base64')

test('renders a signed member card and rejects altered URLs', async t => {
  const requested: string[] = []
  const realFetch = globalThis.fetch
  t.mock.method(globalThis, 'fetch', async (input: string | URL | Request) => {
    const url = String(input instanceof Request ? input.url : input)
    // The renderer loads its own WebAssembly from data: URLs; everything else must be the Discord CDN.
    if (url.startsWith('data:')) return realFetch(url)
    requested.push(url)
    if (url.startsWith('https://cdn.discordapp.com/')) return new Response(pixel, { headers: { 'Content-Type': 'image/png' } })
    return new Response('', { status: 404 })
  })
  const url = cardUrl('https://prism.example', secret, { kind: 'welcome', username: 'นีน่า Nina', server: 'Prism Lounge', count: 1234, color: '#8b5cf6',
    avatar: 'https://cdn.discordapp.com/embed/avatars/2.png' })!
  const response = await GET(new NextRequest(url))
  assert.equal(response.status, 200)
  assert.equal(response.headers.get('content-type'), 'image/png')
  const image = Buffer.from(await response.arrayBuffer())
  assert.deepEqual([...image.subarray(1, 4)].map(code => String.fromCharCode(code)).join(''), 'PNG')
  assert.equal(image.readUInt32BE(16), 1100)
  assert.equal(image.readUInt32BE(20), 380)
  assert.ok(requested.every(item => item.startsWith('https://cdn.discordapp.com/')), 'only the Discord CDN is contacted')

  const tampered = new URL(url)
  tampered.searchParams.set('s', 'A'.repeat(43))
  assert.equal((await GET(new NextRequest(tampered))).status, 404)
  assert.equal((await GET(new NextRequest('https://prism.example/api/cards/greeting'))).status, 404)
})

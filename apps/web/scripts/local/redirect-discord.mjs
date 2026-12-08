// Preload for local runs only: sends the app's Discord REST calls to scripts/local/fake-discord.mjs.
// Use with NODE_OPTIONS="--import ./scripts/local/redirect-discord.mjs". Other hosts are left alone.
const target = process.env.FAKE_DISCORD_URL || 'http://127.0.0.1:5999'
const realFetch = globalThis.fetch

globalThis.fetch = function fetch(input, init) {
  const url = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url
  if (url.startsWith('https://discord.com/api/')) {
    const local = target + url.slice('https://discord.com'.length)
    if (typeof input === 'string' || input instanceof URL) return realFetch(local, init)
    return realFetch(new Request(local, input), init)
  }
  return realFetch(input, init)
}

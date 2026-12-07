import assert from 'node:assert/strict'
import test from 'node:test'
import { configuredVoteUrl } from '../lib/discord/vote-config'
import { defaultLocale, localize, localizePath, publicPages } from '../lib/i18n'
import { pageMetadata } from '../lib/site-metadata'
import sitemap from '../app/sitemap'

test('English is the default, Thai selects Thai copy and both use canonical paths', () => {
  assert.equal(defaultLocale, 'en')
  assert.equal(localize('en', 'Thai', 'English'), 'English')
  assert.equal(localize('th', 'Thai', 'English'), 'Thai')
  assert.equal(localizePath('/en/docs?tab=rooms#preview', 'en'), '/docs?tab=rooms#preview')
  assert.equal(localizePath('/th/premium', 'th'), '/plans')
  assert.equal(localizePath('/', 'en'), '/')
  assert.equal(localizePath('/invite?guild_id=123&locale=th', 'en'), '/invite?guild_id=123')
  assert.equal(localizePath('/api/auth/discord?locale=en', 'en'), '/api/auth/discord')
  assert.equal(localizePath('/api/status', 'en'), '/api/status')
  assert.equal(localizePath('https://discord.com/en', 'en'), 'https://discord.com/en')
  assert.equal(localizePath('#preview', 'en'), '#preview')
})

test('sitemap and metadata advertise only clean public URLs', () => {
  const entries = sitemap()
  assert.equal(entries.length, publicPages.length)
  assert.equal(new Set(entries.map(({ url }) => url)).size, entries.length)
  assert.ok(entries.every(({ url }) => !/^\/(?:en|th|dashboard)(?:\/|$)/.test(new URL(url).pathname)))
  const metadata = pageMetadata({ title: 'Docs', description: 'Read it', path: '/docs' })
  assert.deepEqual(metadata.alternates, { canonical: '/docs' })
  assert.equal(metadata.openGraph?.locale, 'en_US')
})

test('vote links require an exact Top.gg bot listing bound to Discord application configuration', () => {
  const app = '123456789012345678'
  assert.equal(configuredVoteUrl(`https://top.gg/bot/${app}`, app), `https://top.gg/bot/${app}/vote`)
  assert.equal(configuredVoteUrl(`https://top.gg/bot/${app}/vote/`, app), `https://top.gg/bot/${app}/vote`)
  for (const url of [
    'https://top.gg', 'http://top.gg', 'https://top.gg.evil.invalid/bot/' + app,
    'https://top.gg/bot/999456789012345678', `https://top.gg/bot/${app}/?redirect=external`, 'https://top.gg@evil.invalid/',
  ]) {
    assert.equal(configuredVoteUrl(url, app), null)
  }
  assert.equal(configuredVoteUrl(`https://top.gg/bot/${app}`, undefined), null)
})

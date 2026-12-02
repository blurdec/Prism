import assert from 'node:assert/strict'
import test from 'node:test'
import { configuredVoteUrl } from '../lib/discord/vote-config'
import { getLocale, localize, localizePath, locales, publicPages } from '../lib/i18n'
import { pageMetadata } from '../lib/site-metadata'
import sitemap from '../app/sitemap'

test('language-aware links preserve filters, anchors, and authentication endpoints', async () => {
  assert.equal(await getLocale(Promise.resolve({ locale: 'en' })), 'en')
  assert.equal(await getLocale(Promise.resolve({ locale: 'fr' })), 'en')
  assert.equal(localize('en', 'ไทย', 'English'), 'English')
  assert.equal(localizePath('/demo?tab=rooms#preview', 'en'), '/en/demo?tab=rooms#preview')
  assert.equal(localizePath('/en/demo?tab=rooms#preview', 'th'), '/th/demo?tab=rooms#preview')
  assert.equal(localizePath('/', 'en'), '/en')
  assert.equal(localizePath('/invite', 'en'), '/invite?locale=en')
  assert.equal(localizePath('/invite?locale=en', 'th'), '/invite?locale=th')
  assert.equal(localizePath('/api/auth/discord', 'en'), '/api/auth/discord?locale=en')
  assert.equal(localizePath('/api/status', 'en'), '/api/status')
  assert.equal(localizePath('https://discord.com', 'en'), 'https://discord.com')
  assert.equal(localizePath('#preview', 'en'), '#preview')
})

test('sitemap advertises both canonical locales and excludes private pages', () => {
  const entries = sitemap()
  assert.equal(entries.length, publicPages.length * locales.length)
  assert.equal(new Set(entries.map(({ url }) => url)).size, entries.length)
  assert.ok(entries.every(({ url, alternates }) => !url.includes('/dashboard') && alternates?.languages?.['x-default']))
  const metadata = pageMetadata({ title: 'Demo', description: 'Try it', path: '/demo', locale: 'en' })
  assert.equal(metadata.alternates?.canonical, '/en/demo')
  assert.deepEqual(metadata.alternates?.languages, { th: '/th/demo', en: '/en/demo', 'x-default': '/en/demo' })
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

import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { parseStickyChange, stickyPayload } from '../lib/community/sticky'

test('a sticky is scoped to a real channel ID and has a bounded interval and message', () => {
  const rule = { channelId: '123456789012345678', content: ' Rules ', cooldownSeconds: 60 }
  assert.deepEqual(parseStickyChange(rule), { ...rule, content: 'Rules' })
  assert.equal(parseStickyChange({ ...rule, cooldownSeconds: 59 }), null)
  assert.equal(parseStickyChange({ ...rule, content: 'a'.repeat(2001) }), null)
  assert.equal(parseStickyChange({ ...rule, channelId: '123' }), null)
  assert.deepEqual(parseStickyChange({ channelId: rule.channelId, content: null }), { channelId: rule.channelId, content: null })
})

test('sticky payloads suppress mentions and use a Discord idempotency nonce', () => {
  const payload = stickyPayload('@everyone', '123456789012345678')
  assert.deepEqual(payload.allowed_mentions, { parse: [] })
  assert.equal(payload.nonce, '123456789012345678')
  assert.equal(payload.enforce_nonce, true)
})

test('dashboard sections have distinct navigation icons', () => {
  const source = readFileSync(new URL('../app/(server)/dashboard/[guildId]/page.tsx', import.meta.url), 'utf8')
  const icons = [...source.matchAll(/\{ id: '[^']+', label: '[^']+', icon: (\w+) \}/g)].map(([, icon]) => icon)
  assert.ok(icons.length >= 30)
  assert.equal(new Set(icons).size, icons.length)
})

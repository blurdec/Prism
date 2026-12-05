import assert from 'node:assert/strict'
import test from 'node:test'
import { readMemberConfig } from '../src/config.js'
import { redact } from '../src/log.js'

const valid = {
  DISCORD_BOT_TOKEN: 'fixture-token',
  PRISM_MEMBER_EVENTS_TOKEN: 'x'.repeat(32),
  PRISM_MEMBER_EVENTS_ORIGIN: 'https://prism.example',
}

test('reads a valid Member Worker environment', () => {
  const config = readMemberConfig({ ...valid, PRISM_RUST_MEMBER_GUILD_IDS: ' 123456789012345678 ,', PRISM_MEMBER_MESSAGE_CONTENT: 'true' })
  assert.equal(config.origin, 'https://prism.example')
  assert.deepEqual([...config.rustMemberGuilds], ['123456789012345678'])
  assert.equal(config.messageContent, true)
  assert.equal(readMemberConfig(valid).messageContent, false)
})

test('rejects a Member Worker environment that would fail later or leak credentials', () => {
  const bad: Record<string, string>[] = [
    { DISCORD_BOT_TOKEN: '' },
    { PRISM_MEMBER_EVENTS_TOKEN: 'short' },
    { PRISM_MEMBER_EVENTS_ORIGIN: 'http://prism.example' },
    { PRISM_MEMBER_EVENTS_ORIGIN: 'https://user:pass@prism.example' },
    { PRISM_MEMBER_EVENTS_ORIGIN: 'not a url' },
    { PRISM_RUST_MEMBER_GUILD_IDS: '123,abc' },
    { PRISM_MEMBER_MESSAGE_CONTENT: 'yes' },
  ]
  for (const change of bad) assert.throws(() => readMemberConfig({ ...valid, ...change }), Error, JSON.stringify(Object.keys(change)))
  // The error text never repeats the secret.
  try { readMemberConfig({ ...valid, PRISM_MEMBER_EVENTS_TOKEN: 'secret-value' }) } catch (error) {
    assert.ok(!String(error).includes('secret-value'))
  }
})

test('redacts tokens, bearer credentials and hex secrets from log text', () => {
  const discordToken = ['MTA5ODc2NTQzMjEwOTg3NjU0Mw', 'GaBcDe', 'abcdefghijklmnopqrstuvwxyz0123456789AB'].join('.')
  const hex = 'a'.repeat(64)
  const text = redact(`token ${discordToken} sent Bearer ${hex} and secret=hunter2 ok`)
  assert.ok(!text.includes(discordToken) && !text.includes(hex) && !text.includes('hunter2'))
  assert.match(text, /secret=\[redacted\] ok$/)
  assert.equal(redact('Prism member worker connected.'), 'Prism member worker connected.')
})

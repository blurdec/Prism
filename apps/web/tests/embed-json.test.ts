import assert from 'node:assert/strict'
import test from 'node:test'
import { exportEmbedJson, importEmbedJson } from '../lib/embeds/json'

test('portable Discord message JSON round-trips supported content and does not export routing or delivery fields', () => {
  const template = { content: 'Announcement', title: 'Friday', description: 'Meet at 19:00.', color: '#1234ab' }
  const exported = exportEmbedJson(template)
  assert.ok(exported)
  assert.deepEqual(JSON.parse(exported), {
    content: 'Announcement',
    embeds: [{ title: 'Friday', description: 'Meet at 19:00.', color: 0x1234ab }],
  })
  assert.deepEqual(importEmbedJson(exported), template)
  assert.equal(importEmbedJson('{"title":"A","color":0}')?.color, '#000000')
  assert.equal(importEmbedJson('{"content":"Text only","embeds":[]}')?.content, 'Text only')
})

test('import rejects invalid JSON and payload parts the editor cannot represent', () => {
  for (const value of [
    '{',
    '{}',
    '{"content":4}',
    '{"title":"A","color":16777216}',
    '{"title":"A","color":"#123456"}',
    '{"embeds":[{"title":"A"},{"title":"B"}]}',
    '{"embeds":[{"title":"A","fields":[{"name":"x","value":"y"}]}]}',
    '{"content":"A","channelId":"1500000000000000000"}',
    '{"content":"A","allowed_mentions":{"parse":["everyone"]}}',
    JSON.stringify({ content: 'a'.repeat(2001) }),
    ' '.repeat(40_001),
  ]) assert.equal(importEmbedJson(value), null, value.slice(0, 130))
})

test('the import limit accommodates exported drafts with escaped characters', () => {
  const template = {
    content: '\u0001'.repeat(2000),
    title: '\u0001'.repeat(256),
    description: '\u0001'.repeat(4096),
    color: '#1234ab',
  }
  const output = exportEmbedJson(template)
  assert.ok(output)
  assert.deepEqual(importEmbedJson(output), template)
})

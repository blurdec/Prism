import assert from 'node:assert/strict'
import { test } from 'node:test'
import { musicPanel, musicQueueEmbed, musicRequestEmbed, setupPanelCaption, setupPanelMessageId } from '../src/music-embed.js'
import { playbackRows } from '../src/music-panel-controls.js'

test('the setup panel and track receipt preserve their distinct states', () => {
  const track = { title: 'Horizon', artist: 'Prism Studio', durationMs: 192_000, encoded: 'fixture' }
  const receipt = musicRequestEmbed(track, 2).toJSON()
  assert.equal(receipt.author?.name, 'Prism Music · Added to queue')
  assert.equal(receipt.description, 'Prism Studio · 3:12')
  assert.equal(receipt.footer?.text, 'Queue position 2')
  const rows = playbackRows({ id: '00000000-0000-4000-8000-000000000001', paused: true, previous: false, waiting: 0, volume: 80 })
  const panel = musicPanel(musicQueueEmbed(track, [], { paused: true, position: 0 }, '!prism'), 'Paused', rows).toJSON()
  assert.equal(panel.type, 17)
  assert.equal(panel.components.filter(item => item.type === 1).length, 2)
  assert.match(JSON.stringify(panel), /prism-music-banner\.webp/)
  assert.match(JSON.stringify(panel), /Prism Music · Paused/)
  assert.deepEqual(panel.components.at(-1), { type: 10, content: setupPanelCaption })
})

test('music room topic must point to exactly one valid Discord message', () => {
  assert.equal(setupPanelMessageId('Room topic\nPrism Music panel: 1000000000000000001'), '1000000000000000001')
  assert.equal(setupPanelMessageId('Prism Music panel: 1000000000000000001\nPrism Music panel: 1000000000000000002'), null)
  assert.equal(setupPanelMessageId('Prism Music panel: 99999999999999999999'), null)
})

test('music embed displays playback metadata and queue from the worker state', () => {
  const track = { title: 'Snowlight', artist: 'Prism Studio', durationMs: 275_000,
    artworkUrl: 'https://i1.sndcdn.com/artworks-prism.png', encoded: 'internal-lavalink-reference' }
  const waiting = Array.from({ length: 20 }, (_, index) => ({ title: 'Track ' + (index + 1), encoded: 'internal' }))
  const embed = musicQueueEmbed(track, waiting, { position: 88_000, paused: true }, '!prism').toJSON()
  assert.equal(embed.title, 'Snowlight')
  assert.match(embed.description ?? '', /Prism Studio.*1:28 \/ 4:35/s)
  assert.equal(embed.thumbnail?.url, track.artworkUrl)
  assert.equal(embed.footer?.text, 'Paused')
  assert.equal(embed.fields?.[0]?.name, 'Next up · 20 queued')
  assert.match(embed.fields?.[0]?.value ?? '', /^1\. Track 1\n.*10\. Track 10\nAnd 10 more$/s)
  assert.doesNotMatch(JSON.stringify(embed), /internal/)
})

test('music embed distinguishes an empty session, an empty queue, and missing track metadata', () => {
  const playback = { position: Number.NaN, paused: false }
  const empty = musicQueueEmbed(null, [], playback, '!prism').toJSON()
  assert.equal(empty.title, 'Queue is empty')
  assert.match(empty.description ?? '', /!prism play/)
  const active = musicQueueEmbed({ title: 'Untimed', encoded: 'fixture' }, [], playback, '!prism').toJSON()
  assert.equal(active.description, 'Unknown artist')
  assert.equal(active.thumbnail, undefined)
  assert.equal(active.fields?.[0]?.name, 'Queue is empty')
})

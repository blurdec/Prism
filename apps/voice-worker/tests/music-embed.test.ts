import assert from 'node:assert/strict'
import { test } from 'node:test'
import { requestCard, roomPanel, setupPanelCaption, setupPanelMessageId } from '../src/music-embed.js'
import { playbackRows } from '../src/music-panel-controls.js'

test('the room panel shows the paused song, who asked for it, what is next and the controls', () => {
  const track = { title: 'Horizon', artist: 'Prism Studio', durationMs: 192_000, artworkUrl: 'https://i1.sndcdn.com/a.png', encoded: 'internal-reference' }
  const rows = playbackRows({ id: '00000000-0000-4000-8000-000000000001', paused: true, previous: false, waiting: 0, volume: 80 })
  const waiting = Array.from({ length: 7 }, (_, index) => ({ title: 'Track ' + (index + 1), encoded: 'internal' }))
  const panel = roomPanel({ current: { track, requestedBy: '1000000000000000009' }, waiting, paused: true, voiceId: '1000000000000000003', rows }).toJSON()
  const text = JSON.stringify(panel)
  assert.equal(panel.type, 17)
  assert.equal(panel.components.filter(item => item.type === 1).length, 2)
  // While a song plays, its cover replaces the banner: the panel becomes the now-playing card.
  assert.doesNotMatch(text, /prism-music-banner\.webp/)
  assert.match(text, /"url":"https:\/\/i1\.sndcdn\.com\/a\.png"},"description":"Album artwork"/)
  assert.match(text, /หยุดชั่วคราว · Paused/)
  assert.match(text, /## Horizon/)
  assert.match(text, /\*\*Prism Studio\*\*  ·  `3:12`/)
  assert.match(text, /ขอโดย <@1000000000000000009>  ·  <#1000000000000000003>/)
  assert.match(text, /Up next\*\* — 7 เพลง/)
  assert.match(text, /`5` Track 5.*และอีก 2 เพลง/)
  assert.doesNotMatch(text, /internal/)
  assert.deepEqual(panel.components.at(-1), { type: 10, content: setupPanelCaption })
})

test('an idle room panel tells members to type a song name here', () => {
  const text = JSON.stringify(roomPanel({ current: null, waiting: [], paused: false, voiceId: null, rows: [] }).toJSON())
  assert.match(text, /พิมพ์ชื่อเพลงหรือวางลิงก์ในห้องนี้เพื่อเล่น/)
  assert.match(text, /Type a song name or paste a link in this channel to play/)
  assert.match(text, /prism-music-banner\.webp/)
})

test('the request card shows the queue position, artwork and requester', () => {
  const card = requestCard({ title: 'Snow*light', artist: 'Band', durationMs: 275_000, artworkUrl: 'https://i1.sndcdn.com/a.png', encoded: 'x' }, 3, '1000000000000000009').toJSON()
  assert.equal(card.author?.name, 'เพิ่มเข้าคิวแล้ว · ลำดับที่ 3')
  assert.equal(card.title, 'Snow\\*light')
  assert.equal(card.description, '**Band**  ·  `4:35`\nขอโดย <@1000000000000000009>')
  assert.equal(card.image?.url, 'https://i1.sndcdn.com/a.png')
  const plain = requestCard({ title: 'Song', encoded: 'x' }, 0, '1000000000000000009').toJSON()
  assert.equal(plain.author?.name, 'กำลังเล่น · Now playing')
  assert.match(plain.image?.url ?? '', /prism-music-banner/)
})

test('music room topic must point to exactly one valid Discord message', () => {
  assert.equal(setupPanelMessageId('Room topic\nPrism Music panel: 1000000000000000001'), '1000000000000000001')
  assert.equal(setupPanelMessageId('Prism Music panel: 1000000000000000001\nPrism Music panel: 1000000000000000002'), null)
  assert.equal(setupPanelMessageId('Prism Music panel: 99999999999999999999'), null)
})


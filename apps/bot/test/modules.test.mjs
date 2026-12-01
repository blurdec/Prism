import assert from 'node:assert/strict'
import { mkdtemp, rm, symlink, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import test from 'node:test'
import { openDatabase } from '../src/database.mjs'
import { bangkokDay, createEconomy, dailyCredits, packCost } from '../src/economy.mjs'
import { findTrack, listTracks } from '../src/music-files.mjs'
import { readTicketTopic, ticketTopic } from '../src/ticket-topic.mjs'
import { commands } from '../src/commands.mjs'

test('daily credits reset at midnight in Bangkok and are isolated by server', () => {
  const db = openDatabase(':memory:')
  const wallet = createEconomy(db)
  const before = bangkokDay(Date.parse('2026-12-01T16:59:59Z'))
  const after = bangkokDay(Date.parse('2026-12-01T17:00:00Z'))
  assert.equal(before, '2026-12-01')
  assert.equal(after, '2026-12-02')
  assert.equal(wallet.claim('1', '10', before), true)
  assert.equal(wallet.claim('1', '10', before), false)
  assert.equal(wallet.claim('1', '10', after), true)
  assert.equal(wallet.claim('1', '10', before), false)
  assert.equal(wallet.balance('1', '10'), dailyCredits * 2)
  assert.equal(wallet.balance('2', '10'), 0)
  assert.equal(wallet.leaderboard('1')[0].user_id, '10')
  assert.deepEqual(wallet.leaderboard('2'), [])
  db.close()
})

test('a repeated interaction does not charge credits or grant a second card', () => {
  const db = openDatabase(':memory:')
  const wallet = createEconomy(db)
  assert.equal(wallet.draw('1', '10', '500'), null)
  wallet.claim('1', '10')
  const card = wallet.draw('1', '10', '500')
  assert.ok(card)
  assert.equal(wallet.draw('1', '10', '500').id, card.id)
  assert.equal(wallet.balance('1', '10'), dailyCredits - packCost)
  assert.deepEqual([...wallet.inventory('1', '10')], [[card.id, 1]])
  assert.throws(() => wallet.draw('1', '11', '500'), /ownership/)
  assert.equal(wallet.inventory('1', '11').size, 0)
  db.close()
})

test('credits and ticket settings survive closing and reopening the database', async t => {
  const dir = await mkdtemp(join(tmpdir(), 'prism-persist-'))
  t.after(() => rm(dir, { force: true, recursive: true }))
  const path = join(dir, 'prism.sqlite')
  const first = openDatabase(path)
  createEconomy(first).claim('1', '10')
  first.prepare('INSERT INTO ticket_settings VALUES (?, ?, ?)').run('1', '100', '101')
  first.close()
  const next = openDatabase(path)
  assert.equal(createEconomy(next).balance('1', '10'), dailyCredits)
  assert.equal(next.prepare('SELECT role_id FROM ticket_settings WHERE guild_id = ?').get('1').role_id, '101')
  next.close()
})

test('ticket identity is validated and can retain owner and staff when archived', () => {
  const open = { ownerId: '10', roleId: '20', state: 'open', claimedBy: '-' }
  const closed = { ...open, state: 'closed', claimedBy: '30' }
  assert.deepEqual(readTicketTopic(ticketTopic(open)), open)
  assert.deepEqual(readTicketTopic(ticketTopic(closed)), closed)
  assert.equal(readTicketTopic(ticketTopic(open) + ':bogus'), null)
  assert.equal(readTicketTopic('prism-ticket:0:20:open:-'), null)
  assert.equal(readTicketTopic('user-created support channel'), null)
})

test('music accepts hosted audio files and excludes symlinks, URLs, and traversal', async t => {
  const dir = await mkdtemp(join(tmpdir(), 'prism-audio-'))
  t.after(() => rm(dir, { force: true, recursive: true }))
  await Promise.all([writeFile(join(dir, 'Warmup.mp3'), ''), writeFile(join(dir, 'Notes.txt'), '')])
  await symlink(join(dir, 'Warmup.mp3'), join(dir, 'Link.mp3'), 'file').catch(error => {
    if (process.platform !== 'win32' || error.code !== 'EPERM') throw error
  })
  const tracks = await listTracks(dir)
  assert.deepEqual(tracks.map(track => track.name), ['Warmup.mp3'])
  assert.equal(findTrack(tracks, ' Warmup.MP3 ').name, 'Warmup.mp3')
  assert.equal(findTrack(tracks, '../Warmup.mp3'), null)
  assert.equal(findTrack(tracks, 'https://example.com/Warmup.mp3'), null)
})

test('the command registry documents all shipped command paths', async () => {
  const fs = await import('node:fs/promises')
  const guide = await fs.readFile(new URL('../COMMANDS.md', import.meta.url), 'utf8')
  const paths = commands.flatMap(command => command.options
    ? command.options.map(sub => `/${command.name} ${sub.name}`)
    : [`/${command.name}`])
  assert.equal(commands.length, 12)
  assert.equal(paths.length, 27)
  assert.equal(new Set(paths).size, paths.length)
  for (const path of paths) {
    assert.ok(guide.includes('\x60' + path + '\x60') || guide.includes('\x60' + path + ' '), path)
  }
})

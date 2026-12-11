import assert from 'node:assert/strict'
import { test } from 'node:test'
import { musicButtons, musicCommand, musicRow, parseMusicButton, parseMusicCommand, parseMusicPanelButton, parseMusicRequestModal } from '../lib/music/commands'

test('music panel scopes buttons to the current request and validates volume bounds', () => {
  const id = '00000000-0000-4000-8000-000000000001'
  const channel = '123456789012345678'
  const message = '223456789012345678'
  assert.deepEqual(parseMusicPanelButton('prism:music:previous:' + id, channel, message),
    { action: 'previous', query: `${id}:${channel}:${message}`, position: null })
  assert.equal(parseMusicPanelButton('prism:music:volume:' + id + ':0', channel, message)?.position, 0)
  assert.equal(parseMusicPanelButton('prism:music:volume:' + id + ':101', channel, message), null)
  assert.equal(parseMusicPanelButton('prism:music:pause:' + id + ':50', channel, message), null)
})

const data = (name: string, options: unknown[] = []) => ({ name: 'music', options: [{ type: 1, name, options }] })

test('/music reads each subcommand and rejects missing or out-of-range options', () => {
  assert.deepEqual(parseMusicCommand(data('play', [{ name: 'query', type: 3, value: '  lofi   beats ' }])), { action: 'play', query: 'lofi beats', position: null })
  assert.deepEqual(parseMusicCommand(data('remove', [{ name: 'position', type: 4, value: 3 }])), { action: 'remove', query: null, position: 3 })
  assert.deepEqual(parseMusicCommand(data('skip')), { action: 'skip', query: null, position: null })
  assert.equal(parseMusicCommand(data('play', [{ name: 'query', type: 3, value: '   ' }])), null)
  assert.equal(parseMusicCommand(data('play', [{ name: 'query', type: 3, value: 'x'.repeat(201) }])), null)
  assert.equal(parseMusicCommand(data('remove', [{ name: 'position', type: 4, value: 21 }])), null)
  assert.equal(parseMusicCommand(data('volume')), null)
  assert.equal(parseMusicCommand(null), null)
})

test('queue buttons accept only the five controls and are labelled in the member language', () => {
  assert.deepEqual(parseMusicButton('prism:music:skip'), { action: 'skip', query: null, position: null })
  assert.equal(parseMusicButton('prism:music:play'), null)
  assert.equal(parseMusicButton('prism:ticket:skip'), null)
  const [row] = musicButtons(true)
  assert.deepEqual(row.components.map(button => button.custom_id), ['prism:music:pause', 'prism:music:resume', 'prism:music:skip', 'prism:music:stop', 'prism:music:queue'])
  assert.equal(row.components[0]!.label, 'หยุดชั่วคราว')
  assert.equal(musicButtons(false)[0].components[0]!.label, 'Pause')
})

test('/music defines every subcommand, and the queued row keeps the interaction id and language', () => {
  assert.deepEqual(musicCommand.options?.map(option => option.name), ['play', 'queue', 'skip', 'pause', 'resume', 'stop', 'shuffle', 'clear', 'remove', 'volume', 'join', 'leave'])
  const parse = (sub: string, options: unknown[] = []) => parseMusicCommand({ options: [{ type: 1, name: sub, options }] })
  assert.deepEqual(parse('volume', [{ type: 4, name: 'percent', value: 40 }]), { action: 'volume', query: null, position: 40 })
  assert.equal(parse('volume', [{ type: 4, name: 'percent', value: 101 }]), null)
  assert.deepEqual(parse('leave'), { action: 'stop', query: null, position: null })
  assert.deepEqual(parse('join'), { action: 'join', query: null, position: null })
  const request = { action: 'skip' as const, query: null, position: null }
  assert.deepEqual(musicRow({ id: '223456789012345678', locale: 'en-US' }, request, '323456789012345678', '123456789012345678'),
    { id: '223456789012345678', guildId: '123456789012345678', userId: '323456789012345678', locale: 'en', ...request })
  assert.equal(musicRow({ id: '223456789012345678' }, request, '323456789012345678', '123456789012345678')?.locale, 'th')
  assert.equal(musicRow({ id: 'nope' }, request, '323456789012345678', '123456789012345678'), null)
})

test('a long Apple Music link with a Thai album name is shortened before it is queued', () => {
  const link = `https://music.apple.com/th/album/${encodeURIComponent('ปลายความฝัน-ซิงเกิล').repeat(4)}/1712345678?i=1712345679&l=en-GB`
  const short = 'https://music.apple.com/th/album/1712345678?i=1712345679'
  const slash = parseMusicCommand(data('play', [{ name: 'query', type: 3, value: link }]))
  assert.equal(slash?.query, short)
  const modal = parseMusicRequestModal({ components: [{ type: 1, components: [{ type: 4, custom_id: 'query', value: link }] }] })
  assert.equal(modal?.query, short)
})

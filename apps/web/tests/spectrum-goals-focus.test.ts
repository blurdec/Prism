import assert from 'node:assert/strict'
import { test } from 'node:test'
import { emptyTotals, goalEmbed, progressBar, spectrum, spectrumEmbed, weekStart } from '../lib/community/activity'
import { parseFocusCommand, spectrumTarget } from '../lib/community/activity-commands'
import { goalPeriod, parseGoalInput } from '../lib/community/activity'
import { spectrumChanges } from '../lib/community/activity'

const channel = '1000000000000000006'

test('spectrum weights each activity, blends the colour and always draws 10 squares', () => {
  const empty = spectrum(emptyTotals())
  assert.equal(empty.dominant, null)
  assert.equal([...empty.bar].length, 10)

  // 30 messages (30 points) against 10 songs (30 points): an even split.
  const mixed = spectrum({ ...emptyTotals(), chat: 30, music: 10 })
  assert.equal(mixed.points, 60)
  assert.deepEqual(mixed.shares.map(item => [item.kind, item.share]), [['chat', 0.5], ['music', 0.5]])
  assert.equal([...mixed.bar].length, 10)

  const solo = spectrum({ ...emptyTotals(), voice: 120 })
  assert.equal(solo.dominant, 'voice')
  assert.equal(solo.shares.length, 1)
  assert.equal([...solo.bar].length, 10)

  const reply = spectrumEmbed('Mint', { ...emptyTotals(), chat: 30, music: 10 }, 'th')
  assert.match(reply.title, /Mint/)
  assert.match(reply.description, /50%/)
  assert.match(spectrumEmbed('Mint', emptyTotals(), 'en').description, /No activity/)
})

test('spectrum roles change only for members whose main colour moved', () => {
  const roles = { chat: '2000000000000000001', music: '2000000000000000002' }
  const current = new Map<string, 'chat' | 'music' | 'voice' | null>([['a', 'chat'], ['b', 'music'], ['c', null], ['d', 'voice']])
  const previous = new Map([['a', 'chat'], ['b', 'chat'], ['c', 'music']])
  const changes = spectrumChanges(roles, current, previous)
  assert.deepEqual(changes, [
    { userId: 'b', kind: 'music', add: ['2000000000000000002'], remove: ['2000000000000000001'] },
    { userId: 'c', kind: null, add: [], remove: ['2000000000000000002'] },
    { userId: 'd', kind: 'voice', add: [], remove: [] },
  ])
})

test('goal weeks start Monday 00:00 Bangkok time', () => {
  // Sunday 2026-12-13 20:00 UTC is Monday 03:00 in Bangkok.
  assert.equal(weekStart(new Date('2026-12-13T20:00:00Z')).toISOString(), '2026-12-13T17:00:00.000Z')
  // Thursday 2026-12-10 10:00 UTC belongs to the week of Monday 2026-12-07.
  assert.equal(weekStart(new Date('2026-12-10T10:00:00Z')).toISOString(), '2026-12-06T17:00:00.000Z')
  const weekly = goalPeriod({ repeatWeekly: true, days: 7 }, new Date('2026-12-10T10:00:00Z'))
  assert.equal(weekly.end.getTime() - weekly.start.getTime(), 7 * 86_400_000)
  const once = goalPeriod({ repeatWeekly: false, days: 3 }, new Date('2026-12-10T18:00:00Z'))
  assert.equal(once.start.toISOString(), '2026-12-10T17:00:00.000Z')
  assert.equal(once.end.toISOString(), '2026-12-13T17:00:00.000Z')
})

test('goal input is checked before it is saved', () => {
  const good = { title: ' Voice week ', metric: 'voice', target: 6000, channelId: channel, rewardShards: 200, rewardRoleId: null, repeatWeekly: true, days: 7 }
  assert.equal(parseGoalInput(good)?.title, 'Voice week')
  assert.equal(parseGoalInput({ ...good, metric: 'likes' }), null)
  assert.equal(parseGoalInput({ ...good, target: 0 }), null)
  assert.equal(parseGoalInput({ ...good, channelId: 'x' }), null)
  assert.equal(parseGoalInput({ ...good, rewardShards: -1 }), null)
  assert.equal(parseGoalInput({ ...good, title: 'x'.repeat(81) }), null)
  assert.equal(parseGoalInput({ ...good, days: 31 }), null)
})

test('the goal message shows progress, rewards and caps at 100%', () => {
  assert.equal(progressBar(5, 10, 10), '▰▰▰▰▰▱▱▱▱▱')
  assert.equal(progressBar(50, 10, 4), '▰▰▰▰')
  const embed = goalEmbed({ title: 'Music week', metric: 'music', target: 100, progress: 150, periodEnd: new Date(), completed: true, rewardShards: 50, rewardRoleId: '2000000000000000003', contributors: 12 })
  assert.match(embed.description, /100%/)
  assert.match(embed.description, /50 Shards \+ <@&2000000000000000003>/)
  assert.match(embed.title, /🎉/)
})

test('/focus start sends minutes, break, rounds and the channel to the worker', () => {
  const start = (options: object[] = []) => ({ options: [{ type: 1, name: 'start', options }] })
  assert.deepEqual(parseFocusCommand(start(), channel), { action: 'focus-start', query: `25:5:4:${channel}`, position: null })
  assert.deepEqual(parseFocusCommand(start([{ name: 'minutes', type: 4, value: 50 }, { name: 'break', type: 4, value: 10 }, { name: 'rounds', type: 4, value: 2 }]), channel)?.valueOf(),
    { action: 'focus-start', query: `50:10:2:${channel}`, position: null })
  assert.equal(parseFocusCommand(start([{ name: 'minutes', type: 4, value: 200 }]), channel), null)
  assert.deepEqual(parseFocusCommand({ options: [{ type: 1, name: 'stop' }] }, channel), { action: 'focus-stop', query: null, position: null })
  assert.equal(parseFocusCommand({ options: [{ type: 1, name: 'stats' }] }, channel), 'stats')
})

test('/spectrum member: shows that member, but not bots', () => {
  const self = { userId: '1000000000000000001', name: 'Mint' }
  assert.deepEqual(spectrumTarget({}, self), self)
  const other = { options: [{ name: 'member', type: 6, value: '1000000000000000002' }], resolved: { users: { '1000000000000000002': { username: 'ari', global_name: 'Ari' } } } }
  assert.deepEqual(spectrumTarget(other, self), { userId: '1000000000000000002', name: 'Ari' })
  const bot = { ...other, resolved: { users: { '1000000000000000002': { username: 'x', bot: true } } } }
  assert.equal(spectrumTarget(bot, self), null)
})

test('a refused Spectrum or ticket form says what to fix', async () => {
  const { spectrumProblem } = await import('../lib/community/activity')
  const { ticketProblem } = await import('../lib/community/settings')
  const role = '1500000000000000021'
  assert.match(spectrumProblem({ enabled: true, roles: { chatter: role, voice: role } }), /different role/)
  assert.match(spectrumProblem({ enabled: true, roles: {} }), /at least one/)
  assert.match(ticketProblem({ enabled: true, categoryId: null, staffRoleId: role }), /category and a staff role/)
  assert.match(ticketProblem({ enabled: false, buttonEmoji: 'ticket please' }), /one emoji/)
  assert.match(ticketProblem({ enabled: false, panelImage: 'http://x.test/a.png' }), /https/)
})

import assert from 'node:assert/strict'
import { test } from 'node:test'
import { serverInfoEmbed, snowflakeTime, utilityReply } from '../lib/discord/utility-commands'
import { globalCommands } from '../lib/discord/global-commands'

const member = { user: { id: '200000000000000001', username: 'ari', global_name: 'Ari', avatar: 'abc' }, nick: null, roles: ['300000000000000001'], joined_at: '2025-01-01T00:00:00.000Z' }
const base = { guild_id: '100000000000000001', member }
const withOptions = (options: unknown[], resolved?: unknown) => ({ ...base, data: { options, ...(resolved ? { resolved } : {}) } })

test('utility commands are registered globally', () => {
  for (const name of ['avatar', 'userinfo', 'serverinfo', 'poll', 'roll', 'choose']) assert.ok(globalCommands.some(command => command.name === name), name)
})

test('/avatar shows the caller, or the picked member from resolved data', () => {
  const own = utilityReply('avatar', withOptions([]), 'th')!
  assert.equal(own.embeds![0]!.image!.url, 'https://cdn.discordapp.com/avatars/200000000000000001/abc.png?size=1024')
  const other = utilityReply('avatar', withOptions([{ name: 'user', value: '200000000000000002' }],
    { users: { '200000000000000002': { id: '200000000000000002', username: 'bo', avatar: null } } }), 'en')!
  assert.match(other.embeds![0]!.title!, /bo/)
  assert.match(other.embeds![0]!.image!.url, /embed\/avatars\/\d\.png/)
})

test('/userinfo lists account age, join date and roles', () => {
  const reply = utilityReply('userinfo', withOptions([]), 'th')!
  const fields = reply.embeds![0]!.fields!
  assert.match(fields[0]!.value, /<@200000000000000001>/)
  assert.ok(fields.some(field => field.value.includes('<@&300000000000000001>')))
  assert.equal(snowflakeTime('175928847299117063'), 1462015105796)
})

test('/roll and /choose use the random source', () => {
  assert.equal(utilityReply('roll', withOptions([{ name: 'sides', value: 20 }, { name: 'dice', value: 2 }]), 'en', () => 4)!.content, '🎲 Rolled 2d20: **10** (5 + 5)')
  assert.match(utilityReply('choose', withOptions([{ name: 'options', value: 'pizza, sushi, tacos' }]), 'en', () => 1)!.content!, /\*\*sushi\*\*/)
  assert.equal(utilityReply('choose', withOptions([{ name: 'options', value: 'only one' }]), 'en')!.private, true)
})

test('/poll builds a native Discord poll', () => {
  const reply = utilityReply('poll', withOptions([{ name: 'question', value: 'Lunch?' }, { name: 'options', value: 'rice, noodles,  , pizza' }, { name: 'hours', value: 4 }]), 'en')!
  assert.deepEqual(reply.poll, { question: { text: 'Lunch?' }, answers: [{ poll_media: { text: 'rice' } }, { poll_media: { text: 'noodles' } }, { poll_media: { text: 'pizza' } }], duration: 4, allow_multiselect: false, layout_type: 1 })
  assert.equal(utilityReply('poll', withOptions([{ name: 'question', value: 'Lunch?' }, { name: 'options', value: 'rice' }]), 'en')!.private, true)
})

test('other names are not utility commands, and /serverinfo reads the guild', () => {
  assert.equal(utilityReply('play', withOptions([]), 'en'), null)
  const embed = serverInfoEmbed({ id: '100000000000000001', name: 'Prism Lab', owner_id: '200000000000000001', approximate_member_count: 1234, approximate_presence_count: 56, roles: [{}, {}], emojis: [], premium_tier: 1, premium_subscription_count: 3 }, 'en')!
  assert.equal(embed.title, 'Prism Lab')
  assert.ok(embed.fields!.some(field => field.value.startsWith('1,234')))
  assert.equal(serverInfoEmbed(null, 'en'), null)
})

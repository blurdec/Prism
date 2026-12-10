import assert from 'node:assert/strict'
import { test } from 'node:test'
import { parsePartnerInput, partnerEmbed, partnerWeekStart } from '../lib/community/partners'
import { defaultCommunity, readCommunity } from '../lib/community/settings'
import { desiredGuildCommands } from '../lib/community/commands'

const staff = '1990000000000000002', contact = '1990000000000000003'

test('partner settings load, validate and register /partner only when on', () => {
  const defaults = defaultCommunity()
  assert.equal(defaults.partners.enabled, false)
  const on = { ...defaults.partners, enabled: true, channelId: '1990000000000000001' }
  assert.deepEqual(readCommunity({ ...defaults, partners: on }).partners, on)
  assert.deepEqual(readCommunity({ ...defaults, partners: { ...on, channelId: null } }).partners, defaults.partners, 'on without a channel is refused')
  assert.deepEqual(readCommunity({ ...defaults, partners: { ...on, image: 'http://x.test/a.png' } }).partners, defaults.partners)
  assert.ok(!desiredGuildCommands(defaults).some(command => command.name === 'partner'))
  const command = desiredGuildCommands({ ...defaults, partners: on }).find(item => item.name === 'partner')
  assert.equal(command?.default_member_permissions, '32')
})

test('/partner input flattens mentions and line breaks', () => {
  assert.deepEqual(parsePartnerInput({ options: [{ name: 'server', value: ' Bunny\n@everyone ' }, { name: 'contact', value: contact }] }),
    { partner: 'Bunny @​everyone', contactId: contact })
  assert.equal(parsePartnerInput({ options: [{ name: 'server', value: '   ' }] }), null)
  assert.deepEqual(parsePartnerInput({ options: [{ name: 'server', value: 'Shop' }, { name: 'contact', value: 'x' }] }), { partner: 'Shop', contactId: null })
})

test('the thank-you fills every token and keeps the image', () => {
  const settings = { ...defaultCommunity().partners, title: '{partner}', message: '{staff} {contact} {week}/{total}', image: 'https://cdn.example.com/p.png' }
  const embed = partnerEmbed(settings, { partner: 'Bunny', contactId: contact, staffId: staff }, { week: 2, total: 9 })
  assert.equal(embed.title, 'Bunny')
  assert.equal(embed.description, `<@${staff}> <@${contact}> 2/9`)
  assert.deepEqual(embed.image, { url: settings.image })
  assert.equal(embed.color, 0xf9a8d4)
  assert.equal('title' in partnerEmbed({ ...settings, title: '' }, { partner: 'B', contactId: null, staffId: staff }, { week: 1, total: 1 }), false)
})

test('weeks start Monday 00:00 Bangkok time', () => {
  // Sunday 23:30 Bangkok is still the week that began the previous Monday.
  assert.equal(partnerWeekStart(new Date('2026-12-13T16:30:00Z')).toISOString(), '2026-12-06T17:00:00.000Z')
  // Monday 00:30 Bangkok starts a new week.
  assert.equal(partnerWeekStart(new Date('2026-12-13T17:30:00Z')).toISOString(), '2026-12-13T17:00:00.000Z')
})

test('partner counts are per staff member, per week and in total', { skip: !process.env.PRISM_TEST_DATABASE_URL }, async () => {
  const { default: postgres } = await import('postgres')
  const { partnerBoard, recordPartner } = await import('../lib/community/partners-server')
  const url = process.env.PRISM_TEST_DATABASE_URL!
  const config = { databaseUrl: url } as never
  const guild = '1990000000000000009', other = '1990000000000000004'
  const sql = postgres(url, { max: 1 })
  try {
    await sql`delete from prism.audit_logs where guild_id = ${guild}`
    await recordPartner(config, guild, 'Partner test', staff, 'A', null)
    await recordPartner(config, guild, 'Partner test', other, 'B', contact)
    // An old partnership counts in the total but not this week.
    await sql`insert into prism.audit_logs (guild_id, actor_id, event_type, details, created_at) values (${guild}, ${staff}, 'partner.added', '{}', now() - interval '30 days')`
    assert.deepEqual(await recordPartner(config, guild, 'Partner test', staff, 'C', null), { week: 2, total: 3 })
    assert.deepEqual([...await partnerBoard(config, guild)], [{ staffId: staff, week: 2, total: 3 }, { staffId: other, week: 1, total: 1 }])
  } finally {
    await sql`delete from prism.audit_logs where guild_id = ${guild}`
    await sql.end()
  }
})

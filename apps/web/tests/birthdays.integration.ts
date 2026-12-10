import assert from 'node:assert/strict'
import { test } from 'node:test'
import { bangkokToday, birthdayMessage, daysUntil, parseBirthdayCommand, parseTimedRoleCommand, validBirthday } from '../lib/community/birthdays'
import { defaultCommunity, readCommunity } from '../lib/community/settings'
import { desiredGuildCommands } from '../lib/community/commands'

const member = '1990000000000000102', role = '1990000000000000103'
const option = (name: string, value: unknown) => ({ name, value })

test('birthday and timed-role settings load and register their commands only when on', () => {
  const defaults = defaultCommunity()
  assert.deepEqual(readCommunity({}).birthdays, defaults.birthdays, 'older servers load with birthdays off')
  const on = { ...defaults.birthdays, enabled: true, channelId: '1990000000000000101' }
  assert.deepEqual(readCommunity({ birthdays: on }).birthdays, on)
  assert.deepEqual(readCommunity({ birthdays: { ...on, channelId: null } }).birthdays, defaults.birthdays, 'on without a channel is refused')
  assert.ok(!desiredGuildCommands(defaults).some(command => command.name === 'birthday' || command.name === 'temprole'))
  const commands = desiredGuildCommands({ ...defaults, birthdays: on, timedRoles: { enabled: true } })
  assert.ok(commands.some(command => command.name === 'birthday'))
  assert.equal(commands.find(command => command.name === 'temprole')?.default_member_permissions, '268435456')
})

test('birthday dates and command options are checked', () => {
  assert.equal(validBirthday(29, 2), true)
  assert.equal(validBirthday(31, 4), false)
  assert.deepEqual(parseBirthdayCommand({ options: [{ type: 1, name: 'set', options: [option('day', 14), option('month', 2)] }] }), { sub: 'set', day: 14, month: 2 })
  assert.equal(parseBirthdayCommand({ options: [{ type: 1, name: 'set', options: [option('day', 31), option('month', 6)] }] }), null)
  assert.deepEqual(parseTimedRoleCommand({ options: [{ type: 1, name: 'add', options: [option('member', member), option('role', role), option('days', 30)] }] }),
    { sub: 'add', userId: member, roleId: role, minutes: 30 * 1440 })
  assert.equal(parseTimedRoleCommand({ options: [{ type: 1, name: 'add', options: [option('member', member), option('role', role), option('days', 0)] }] }), null, 'at least one hour')
})

test('today is Bangkok time and 29 February is celebrated on the 28th in other years', () => {
  assert.deepEqual(bangkokToday(new Date('2026-12-09T17:30:00Z')), { year: 2026, month: 12, day: 10, includeLeapDay: false })
  assert.equal(bangkokToday(new Date('2027-02-27T18:00:00Z')).includeLeapDay, true)
  assert.equal(daysUntil({ month: 12, day: 10 }, { year: 2026, month: 12, day: 10 }), 0)
  assert.equal(daysUntil({ month: 12, day: 9 }, { year: 2026, month: 12, day: 10 }), 364)
  assert.equal(daysUntil({ month: 2, day: 29 }, { year: 2027, month: 2, day: 1 }), 27)
  const message = birthdayMessage({ message: 'HBD {members} ({count})', color: '#f9a8d4' }, [member], role)
  assert.match(message.embeds[0]!.description, new RegExp(`HBD <@${member}> \\(1\\)`))
  assert.deepEqual(message.allowed_mentions, { users: [member], parse: [] }, 'only the birthday members are pinged')
})

test('birthdays greet once a year and timed roles are removed when they expire', { skip: !process.env.PRISM_TEST_DATABASE_URL }, async () => {
  const { default: postgres } = await import('postgres')
  const server = await import('../lib/community/birthdays-server')
  const url = process.env.PRISM_TEST_DATABASE_URL!
  const config = { databaseUrl: url } as never
  const guild = '1990000000000000109', botId = '1990000000000000110', channel = '1990000000000000111', botRole = '1990000000000000112'
  const sql = postgres(url, { max: 1 })
  const calls: { method: string; path: string; body?: string }[] = []
  // A server where Prism (owner) can manage every role.
  const rt = {
    config, botId, origin: 'https://prism.test',
    async discord(path: string, init?: RequestInit) {
      calls.push({ method: init?.method ?? 'GET', path, body: init?.body as string | undefined })
      if (path === `/guilds/${guild}`) return Response.json({ id: guild, owner_id: '1990000000000000199' })
      if (path === `/guilds/${guild}/roles`) return Response.json([
        { id: guild, name: '@everyone', position: 0, managed: false, permissions: '0' },
        { id: role, name: 'VIP', position: 1, managed: false, permissions: '0' },
        { id: botRole, name: 'Prism', position: 2, managed: true, permissions: String(1n << 28n) },
      ])
      if (path === `/guilds/${guild}/members/${botId}`) return Response.json({ roles: [botRole] })
      return new Response(null, { status: 204 })
    },
  }
  try {
    const birthdays = { ...defaultCommunity().birthdays, enabled: true, channelId: channel, roleId: role }
    await sql`insert into prism.guilds (guild_id, name, settings_json) values (${guild}, 'Birthday test', ${sql.json({ birthdays })})
      on conflict (guild_id) do update set settings_json = excluded.settings_json`
    await sql`delete from prism_community.birthday_runs where guild_id = ${guild}`
    await sql`delete from prism_community.timed_roles where guild_id = ${guild}`
    const now = new Date('2026-12-10T05:00:00Z')
    await server.saveBirthday(config, guild, 'Birthday test', member, 10, 12)
    await server.saveBirthday(config, guild, 'Birthday test', '1990000000000000104', 1, 1)
    const { total, upcoming } = await server.upcomingBirthdays(config, guild, 10, now)
    assert.equal(total, 2)
    assert.deepEqual(upcoming.map(row => row.inDays), [0, 22])

    assert.equal(await server.runBirthdays(rt, now), 1)
    assert.ok(calls.some(call => call.method === 'PUT' && call.path === `/guilds/${guild}/members/${member}/roles/${role}`), 'the birthday role is given ')
    assert.ok(calls.some(call => call.method === 'POST' && call.path === `/channels/${channel}/messages` && call.body?.includes(member)))
    assert.equal(await server.runBirthdays(rt, now), 0, 'the same birthday is greeted once')
    await sql`update prism_community.birthday_runs set created_at = now() - interval '25 hours' where guild_id = ${guild}`
    calls.length = 0
    await server.runBirthdays(rt, now)
    assert.ok(calls.some(call => call.method === 'DELETE' && call.path.endsWith(`/members/${member}/roles/${role}`)), 'the role ends after 24 hours')

    assert.equal(await server.grantTimedRole(rt, guild, 'Birthday test', { userId: member, roleId: role, minutes: 60, grantedBy: botId }), null)
    assert.equal((await server.listTimedRoles(config, guild)).length, 1)
    assert.equal(await server.runTimedRoles(rt), 0, 'not expired yet')
    await sql`update prism_community.timed_roles set expires_at = now() - interval '1 minute' where guild_id = ${guild}`
    calls.length = 0
    assert.equal(await server.runTimedRoles(rt), 1)
    assert.ok(calls.some(call => call.method === 'DELETE' && call.path.endsWith(`/members/${member}/roles/${role}`)))
    assert.equal((await server.listTimedRoles(config, guild)).length, 0)
  } finally {
    await sql`delete from prism.guilds where guild_id = ${guild}`
    await sql.end()
  }
})

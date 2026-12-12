import assert from 'node:assert/strict'
import { test } from 'node:test'
import { defaultCommunity, managerModules, parseCommunityChange, readCommunity, reservedCommandNames } from '../lib/community/settings'
import {
  antiNukeAlert, bangkokDay, chamberName, coinflip, commandInput, commandShape, countStars, dice, expiredMessages, featureRules, heldFacets,
  parseAuditEvent, plainText, profileText, snowflakeTime, starboardPayload, toolCommands, validBet, windowKey, workAmount,
} from '../lib/community/tools'
import { parseAdjustment, parseFacetAction, parseScheduleAction, parseSlowmode } from '../lib/community/tool-requests'

const id = (n: number) => String(1500000000000000000n + BigInt(n))
const defaults = defaultCommunity()

test('Wave 3 settings parse strictly and fall back to defaults when stored values are invalid', () => {
  const shards = { ...defaults.shards, enabled: true }
  assert.deepEqual(parseCommunityChange({ module: 'shards', settings: shards }), { module: 'shards', settings: shards })
  assert.equal(parseCommunityChange({ module: 'shards', settings: { ...shards, workMin: 90, workMax: 10 } }), null, 'range inverted')
  assert.equal(parseCommunityChange({ module: 'shards', settings: { ...shards, extra: 1 } }), null, 'unknown key')
  assert.equal(parseCommunityChange({ module: 'chambers', settings: { ...defaults.chambers, enabled: true } }), null, 'needs a lobby and category')
  assert.equal(parseCommunityChange({ module: 'starboard', settings: { ...defaults.starboard, emoji: '<:x:1>' } }), null, 'custom emoji refused')
  assert.equal(parseCommunityChange({ module: 'starboard', settings: { ...defaults.starboard, channelId: id(1), ignoredChannelIds: [id(1)] } }), null)
  assert.equal(parseCommunityChange({ module: 'antiNuke', settings: { ...defaults.antiNuke, enabled: true } }), null, 'needs an alert channel')
  assert.equal(parseCommunityChange({ module: 'antiNuke', settings: { ...defaults.antiNuke, actions: ['ban', 'ban'] } }), null, 'duplicates refused')
  assert.equal(parseCommunityChange({ module: 'staff', settings: { managers: [{ roleId: id(2), modules: [] }] } }), null, 'empty modules')
  assert.equal(parseCommunityChange({ module: 'staff', settings: { managers: [{ roleId: id(2), modules: ['staff'] }] } }), null, 'staff is never delegated')
  const facets = Array.from({ length: 21 }, (_, n) => ({ id: 'facet' + String(n).padStart(3, '0'), name: 'F' + n, emoji: '', description: '', autoLevel: null }))
  assert.equal(parseCommunityChange({ module: 'profiles', settings: { enabled: true, facets } }), null, 'at most 20 Facets')
  assert.ok(parseCommunityChange({ module: 'profiles', settings: { enabled: true, facets: facets.slice(0, 20) } }))
  assert.equal(parseCommunityChange({ module: 'autoDelete', settings: { rules: [
    { id: 'aaaa1111', channelId: id(3), afterMinutes: 5, keepPinned: true }, { id: 'bbbb2222', channelId: id(3), afterMinutes: 9, keepPinned: true }] } }), null, 'one rule per channel')
  const stored = readCommunity({ shards: { enabled: 'yes' }, antiNuke: null })
  assert.deepEqual(stored.shards, defaults.shards)
  assert.deepEqual(stored.antiNuke, defaults.antiNuke)
  assert.equal(stored.antiNuke.mode, 'alert', 'Anti-nuke defaults to alert only')
  for (const name of ['shards', 'profile', 'chamber', 'remind']) assert.ok(reservedCommandNames.includes(name))
})

test('Manager roles open only the modules they were given', () => {
  const staff = { managers: [{ roleId: id(1), modules: ['tickets', 'shards'] as const }, { roleId: id(2), modules: ['cases'] as const }] }
  const parsed = parseCommunityChange({ module: 'staff', settings: { managers: staff.managers.map(m => ({ ...m, modules: [...m.modules] })) } })
  assert.ok(parsed && parsed.module === 'staff')
  assert.deepEqual(managerModules(parsed.settings, [id(1)]), ['tickets', 'shards'])
  assert.deepEqual(managerModules(parsed.settings, [id(1), id(2)]), ['tickets', 'cases', 'shards'])
  assert.deepEqual(managerModules(parsed.settings, [id(9)]), [])
  assert.deepEqual(managerModules(defaults.staff, [id(1)]), [], 'no managers configured')
})

test('slash commands follow the modules and compare stably with what Discord returns', () => {
  assert.deepEqual(toolCommands(defaults), [], 'nothing when every module is off')
  const on = { ...defaults, shards: { ...defaults.shards, enabled: true, games: false }, reminders: { enabled: true, maxPerMember: 3 } }
  const commands = toolCommands(on)
  assert.deepEqual(commands.map(command => command.name), ['shards', 'remind'])
  assert.deepEqual(commands[0]!.options!.map(option => option.name), ['balance', 'daily', 'work', 'pay', 'leaderboard', 'history'], 'games hidden when off')
  // Discord echoes extra fields and omits required:false; the comparison ignores both.
  const echoed = { ...commands[1]!, id: '1', version: '2', options: commands[1]!.options!.map(option => ({ ...option, name_localizations: null,
    options: option.options?.map(inner => ({ ...inner, required: inner.required ?? false })) })) }
  assert.equal(commandShape(echoed), commandShape(commands[1]!))
  const games = toolCommands({ ...on, shards: { ...on.shards, games: true, maxBet: 900 } })[0]!
  assert.equal(games.options!.find(option => option.name === 'dice')!.options![0]!.max_value, 900)
  assert.notEqual(commandShape(games), commandShape(commands[0]!))
})

test('command input reads the subcommand and its options', () => {
  assert.deepEqual(commandInput({ options: [{ type: 1, name: 'coinflip', options: [{ name: 'bet', value: 50 }, { name: 'side', value: 'heads' }] }] }),
    { sub: 'coinflip', values: { bet: 50, side: 'heads' } })
  assert.deepEqual(commandInput(null), { sub: null, values: {} })
  assert.deepEqual(commandInput({ options: [{ type: 1, name: 'view', options: [{ name: 'member', value: { bad: true } }] }] }), { sub: 'view', values: {} })
})

test('Shards games and amounts', () => {
  assert.deepEqual(coinflip(100, 'heads', 0.1), { won: true, amount: 100, detail: 'The coin landed on **heads**.' })
  assert.equal(coinflip(100, 'heads', 0.9).amount, -100)
  assert.equal(dice(50, 3, 3).amount, 200)
  assert.equal(dice(50, 3, 4).amount, -50)
  const shards = defaults.shards
  assert.equal(validBet(9, shards), false); assert.equal(validBet(10, shards), true)
  assert.equal(validBet(shards.maxBet + 1, shards), false); assert.equal(validBet(10.5, shards), false)
  assert.equal(workAmount(shards, 0), shards.workMin)
  assert.equal(workAmount(shards, 0.999999), shards.workMax)
  assert.equal(bangkokDay(Date.UTC(2026, 11, 3, 16, 59)), '2026-12-03')
  assert.equal(bangkokDay(Date.UTC(2026, 11, 3, 17, 0)), '2026-12-04', 'midnight in Bangkok')
})

test('profiles, Facets and text from members are safe', () => {
  const facets = [{ id: 'aaaa1111', name: 'Helper', emoji: '🛟', description: '', autoLevel: null }, { id: 'bbbb2222', name: 'Veteran', emoji: '', description: '', autoLevel: 10 }]
  assert.deepEqual(heldFacets(facets, ['aaaa1111'], 3).map(f => f.id), ['aaaa1111'])
  assert.deepEqual(heldFacets(facets, [], 10).map(f => f.id), ['bbbb2222'], 'unlocked by level')
  assert.equal(plainText('hi @everyone <@&123> <@!456>\u0007', 100), 'hi @​everyone @123 @456')
  const text = profileText({ userId: id(1), bio: 'line\nbreak', level: 4, xp: 900, balance: 1, facets: [], light: true, shards: false })
  assert.match(text, /Light level \*\*4\*\*/); assert.doesNotMatch(text, /Shard/); assert.match(text, /> line break/); assert.match(text, /No Facets yet/)
})

test('Chamber names, starboard posts and auto delete selection', () => {
  assert.equal(chamberName('{name}’s Chamber', '  A​li\nce  '), 'Alice’s Chamber')
  assert.equal(chamberName('{name}', '​'), 'Member')
  assert.equal(countStars([{ id: id(1) }, { id: id(2), bot: true }, { id: id(3) }, { id: 'bad' }], id(3)), 1, 'author and bots excluded')
  assert.equal(countStars(null, null), 0)
  const payload = starboardPayload({ guildId: id(1), channelId: id(2), messageId: id(3), emoji: '⭐', stars: 4,
    message: { author: { username: 'sam' }, content: '@everyone look', attachments: [{ content_type: 'image/png', url: 'https://cdn.example/a.png' }, { content_type: 'image/png', url: 'http://x' }] } })
  assert.deepEqual(payload.allowed_mentions, { parse: [] })
  assert.equal(payload.embeds[0]!.image?.url, 'https://cdn.example/a.png')
  const now = snowflakeTime(id(0)) + 30 * 86_400_000
  const at = (ms: number) => String(((BigInt(ms) - 1_420_070_400_000n) << 22n))
  const messages = [
    { id: at(now - 10 * 60_000) }, { id: at(now - 2 * 60_000) }, { id: at(now - 20 * 86_400_000) }, { id: at(now - 30 * 60_000), pinned: true },
  ]
  assert.deepEqual(expiredMessages(messages, 5, true, now), { bulk: [messages[0]!.id], single: [messages[2]!.id] })
  assert.equal(expiredMessages(messages, 5, false, now).bulk.length, 2, 'pinned included when not kept')
  assert.deepEqual(expiredMessages('nope', 5, true, now), { bulk: [], single: [] })
})

test('Anti-nuke audit events and alerts', () => {
  assert.deepEqual(parseAuditEvent({ kind: 'audit', id: id(1), actionType: 12, actorId: id(2), targetId: null }), { kind: 'audit', id: id(1), actionType: 12, actorId: id(2), targetId: null })
  assert.equal(parseAuditEvent({ kind: 'audit', id: 'x', actionType: 12, actorId: id(2), targetId: null }), null)
  assert.equal(windowKey(id(2), 60, 119_999), windowKey(id(2), 60, 60_000))
  assert.notEqual(windowKey(id(2), 60, 120_000), windowKey(id(2), 60, 60_000))
  const alert = antiNukeAlert({ actorId: id(2), action: 'channelDelete', count: 3, windowSeconds: 60, stripped: [], note: null })
  assert.deepEqual(alert.allowed_mentions, { parse: [] })
  assert.match(alert.content, /did not change any roles/)
  assert.deepEqual(featureRules(null), { lobbyChannelId: null, chambers: false, starEmoji: null, antiNuke: false })
})

test('dashboard action bodies are validated', () => {
  const uuid = '0f8fad5b-d9cb-469f-a165-70867728950e'
  assert.ok(parseAdjustment({ userId: id(1), amount: -5, reason: 'Refund', requestId: uuid }))
  assert.equal(parseAdjustment({ userId: id(1), amount: 0, reason: 'x', requestId: uuid }), null)
  assert.equal(parseAdjustment({ userId: id(1), amount: 5, reason: ' ', requestId: uuid }), null)
  assert.equal(parseFacetAction({ action: 'award', facetId: 'AAAA', userId: id(1) }), null)
  const now = Date.now()
  assert.equal(parseScheduleAction({ action: 'create', requestId: uuid, channelId: id(1), content: 'Hi', runAt: new Date(now + 30_000).toISOString(), repeatHours: 0 }, now), null, 'too soon')
  assert.ok(parseScheduleAction({ action: 'create', requestId: uuid, channelId: id(1), content: 'Hi', runAt: new Date(now + 120_000).toISOString(), repeatHours: 24 }, now))
  assert.equal(parseScheduleAction({ action: 'create', requestId: uuid, channelId: id(1), content: 'Hi', runAt: new Date(now + 120_000).toISOString(), repeatHours: 12 }, now), null)
  assert.deepEqual(parseScheduleAction({ action: 'cancel', id: '42' }), { action: 'cancel', id: '42' })
  assert.deepEqual(parseSlowmode({ channelId: id(1), seconds: 7 }), { channelId: id(1), seconds: 7 })
  assert.equal(parseSlowmode({ channelId: id(1), seconds: 21_601 }), null)
  assert.deepEqual(parseSlowmode({ channelId: id(1), seconds: 30 }), { channelId: id(1), seconds: 30 })
})

test('profile, reminder and timed-role replies follow the member’s language, Thai by default', async () => {
  const { reminderText } = await import('../lib/community/tools')
  const { thaiTimedRoleProblem } = await import('../lib/community/birthdays')
  const profile = { userId: id(1), bio: '', level: 4, xp: 900, balance: 1, facets: [], light: true, shards: false }
  assert.match(profileText(profile, 'th'), /เลเวล Light \*\*4\*\*/)
  assert.match(profileText(profile, 'th'), /ยังไม่มี Facet/)
  assert.match(profileText(profile), /No Facets yet/)
  assert.match(reminderText('th').set(3, new Date(0)), /ตั้งการเตือน \*\*#3\*\*/)
  assert.match(reminderText('en').set(3, new Date(0)), /Reminder \*\*#3\*\*/)
  assert.equal(reminderText('th').cancelled(3), 'ยกเลิกการเตือน #3 แล้ว')
  assert.equal(thaiTimedRoleProblem('That member is not in this server.'), 'สมาชิกคนนี้ไม่อยู่ในเซิร์ฟเวอร์')
  assert.equal(thaiTimedRoleProblem('Some roles cannot be given: Mods'), 'ให้ยศบางยศไม่ได้: Mods')
  assert.equal(thaiTimedRoleProblem('Something new'), 'Something new')
})

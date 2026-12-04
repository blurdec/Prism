import assert from 'node:assert/strict'
import test from 'node:test'
import glyphData from '../lib/server-setup/glyphs.json'
import { checkName, formatName, normalizeName, plainName, resolveName, styles } from '../lib/server-setup/names'
import { buildPlan, defaultOptions, emptySnapshot, parseOptions, permissionBit, templates, type Snapshot } from '../lib/server-setup/plan'

const guild = '1100000000000000001'
const all = ((1n << 64n) - 1n).toString()

test('whitelisted emoji are single code points with default emoji presentation', () => {
  for (const emoji of glyphData.emoji) {
    assert.equal([...emoji].length, 1, emoji)
    assert.match(emoji, /^\p{Emoji_Presentation}$/u, emoji)
  }
  for (const symbol of [...glyphData.safeSymbols, ...glyphData.extendedSymbols]) {
    assert.equal([...symbol].length, 1, symbol)
    assert.doesNotMatch(symbol, /\p{Extended_Pictographic}/u, symbol)
  }
})

test('templates are data with unique keys, 3-5 channels per category, welcome or rules first and no Administrator role', () => {
  assert.deepEqual(templates.map(template => template.id), ['community', 'gaming', 'study', 'creator'])
  for (const template of templates) {
    const keys = [...template.roles.map(role => 'role:' + role.key), ...template.categories.flatMap(category =>
      ['cat:' + category.key, ...category.channels.map(channel => 'ch:' + channel.key)])]
    assert.equal(new Set(keys).size, keys.length, template.id)
    assert.ok(['welcome', 'rules'].includes(template.categories[0]!.channels[0]!.key), template.id)
    for (const category of template.categories) assert.ok(category.channels.length >= 3 && category.channels.length <= 5, category.key)
    for (const role of template.roles) {
      assert.ok(!role.permissions.includes('ADMINISTRATOR'))
      for (const permission of role.permissions) assert.ok(permission in permissionBit, permission)
    }
    for (const channel of template.categories.flatMap(category => category.channels)) {
      assert.ok(glyphData.emoji.includes(channel.emoji), channel.emoji)
      for (const locale of ['th', 'en'] as const) assert.ok(channel.names[locale].length > 0)
    }
  }
})

test('text channel names are normalized the way Discord documents and never contain spaces', () => {
  assert.equal(normalizeName('  Hello  World ', 'text'), 'hello-world')
  assert.equal(normalizeName('  Hello  World ', 'voice'), 'Hello World')
  for (const style of styles) for (const tier of ['safe', 'extended'] as const) {
    const name = formatName({ styleId: style.id, tier, separator: '‧', blanks: false, kind: 'text', base: 'Rules', emoji: '📜', index: 0 })
    assert.doesNotMatch(name, /\s|[A-Z]/, style.id + tier)
    assert.ok(name.includes('rules'))
  }
})

test('soft prism decorates in extended tier and stays inside the safe whitelist in safe tier', () => {
  const extended = formatName({ styleId: 'soft-prism', tier: 'extended', separator: '‧', blanks: false, kind: 'category', base: 'Welcome', emoji: '', index: 0 })
  assert.equal(extended, '✦ ꒰ WELCOME ꒱ ✦')
  const voiceCategory = formatName({ styleId: 'soft-prism', tier: 'extended', separator: '‧', blanks: false, kind: 'category', base: 'Voice', emoji: '', index: 1, voiceCategory: true })
  assert.equal(voiceCategory, '☆ ꒰ VOICE ꒱ ☆')
  for (const kind of ['category', 'text', 'voice', 'role'] as const) {
    const safe = formatName({ styleId: 'soft-prism', tier: 'safe', separator: '‧', blanks: false, kind, base: 'Lounge', emoji: '🎧', index: 2 })
    assert.deepEqual(checkName(safe, { tier: 'safe' }).warnings.filter(item => item !== 'sidebar_truncation'), [], safe)
  }
  // A separator outside the selected tier falls back to the style default.
  assert.equal(formatName({ styleId: 'prism-glow', tier: 'safe', separator: '︱', blanks: false, kind: 'text', base: 'rules', emoji: '📜', index: 0 }), '📜・rules')
  assert.equal(formatName({ styleId: 'clean', tier: 'extended', separator: '︱', blanks: false, kind: 'text', base: 'rules', emoji: '📜', index: 0 }), 'rules')
})

test('forbidden characters force a plain fallback instead of failing the run', () => {
  for (const bad of ['🛡️ staff', '❤️ love', '👨‍👩‍👧 family', '🇹🇭 thai', '<:prism:123456789012345678> x', '👍🏽 ok', 'a\u0007b']) {
    assert.ok(checkName(bad, { tier: 'extended' }).issues.includes('forbidden'), bad)
    const resolved = resolveName({ styleId: 'soft-prism', tier: 'extended', separator: '‧', blanks: false, kind: 'text', base: 'Staff room', emoji: '🎧', index: 0, override: bad })
    assert.equal(resolved.fallback, true)
    assert.equal(resolved.name, 'staff-room')
  }
  assert.ok(checkName('x'.repeat(101), { tier: 'safe' }).issues.includes('too_long'))
  assert.ok(checkName('   ', { tier: 'safe' }).issues.includes('empty'))
  assert.ok(checkName('ㅤrules', { tier: 'extended' }).issues.includes('experimental_blank'))
  assert.deepEqual(checkName('ㅤrules', { tier: 'extended', blanks: true }).issues, [])
  // Rare glyphs typed by hand are allowed with a warning, and stripped from the plain fallback.
  assert.ok(checkName('୨୧rules', { tier: 'safe' }).warnings.includes('outside_whitelist'))
  assert.ok(checkName('୨୧rules', { tier: 'extended' }).warnings.includes('rare_glyph'))
  assert.ok(checkName('a-very-long-channel-name-over-25', { tier: 'safe' }).warnings.includes('sidebar_truncation'))
  assert.equal(plainName('ʚ Lounge ɞ', 'voice'), 'Lounge')
  assert.equal(plainName('ห้อง เรียน', 'text'), 'ห้อง-เรียน')
})

test('options are validated strictly', () => {
  assert.ok(parseOptions(defaultOptions()))
  assert.equal(parseOptions({ ...defaultOptions(), templateId: 'nope' }), null)
  assert.equal(parseOptions({ ...defaultOptions(), separator: '︱' }), null)
  assert.ok(parseOptions({ ...defaultOptions(), tier: 'extended', separator: '︱' }))
  assert.equal(parseOptions({ ...defaultOptions(), overrides: { 'ch:rules': 'x'.repeat(101) } }), null)
  assert.equal(parseOptions({ ...defaultOptions(), decisions: { 'ch:rules': 'reuse:abc' } }), null)
  assert.equal(parseOptions({ ...defaultOptions(), overrides: { '__proto__x': 'a' } }), null)
})

test('an empty server plans every item for creation and can be applied', () => {
  const plan = buildPlan(defaultOptions(), { ...emptySnapshot, roles: [{ id: guild, name: '@everyone', position: 0, managed: false }] })
  assert.equal(plan.counts.blocked, 0)
  assert.equal(plan.counts.reuse, 0)
  assert.ok(plan.canApply)
  assert.deepEqual(plan.items.slice(0, 3).map(item => item.key), ['role:member', 'role:mod', 'role:admin'])
  const announcements = plan.items.find(item => item.key === 'ch:announcements')!
  assert.equal(announcements.discordType, 0)
  assert.ok(announcements.notes.includes('announcement_as_text'))
  assert.equal(buildPlan(defaultOptions(), { ...emptySnapshot, features: ['COMMUNITY'] }).items.find(item => item.key === 'ch:announcements')!.discordType, 5)
})

test('re-running reuses exact matches, asks about similar names and blocks on missing permissions', () => {
  const first = buildPlan(defaultOptions(), emptySnapshot)
  const ids = (index: number) => String(1200000000000000000n + BigInt(index))
  const created = new Map(first.items.map((item, index) => [item.key, ids(index)]))
  const snapshot: Snapshot = {
    features: [], shared: all,
    roles: first.items.filter(item => item.kind === 'role').map((item, index) => ({ id: created.get(item.key)!, name: item.name, position: index + 1, managed: false })),
    channels: first.items.filter(item => item.kind !== 'role').map(item => ({
      id: created.get(item.key)!, name: item.name, type: item.discordType!, parentId: item.parentKey ? created.get(item.parentKey)! : null,
    })),
  }
  const again = buildPlan(defaultOptions(), snapshot)
  assert.equal(again.counts.create, 0, 'an identical second run creates nothing')
  assert.equal(again.counts.reuse, first.items.length)
  assert.equal(again.canApply, true)

  // Discord's default #general in another category is only suggested.
  const similar = buildPlan(defaultOptions(), { ...emptySnapshot, channels: [{ id: ids(900), name: 'general', type: 0, parentId: null }] })
  const general = similar.items.find(item => item.key === 'ch:general')!
  assert.equal(general.status, 'similar')
  assert.equal(general.needsDecision, true)
  assert.equal(similar.canApply, false)
  const decided = buildPlan({ ...defaultOptions(), decisions: { 'ch:general': 'reuse:' + ids(900) } },
    { ...emptySnapshot, channels: [{ id: ids(900), name: 'general', type: 0, parentId: null }] })
  assert.equal(decided.items.find(item => item.key === 'ch:general')!.existingId, ids(900))
  assert.equal(decided.canApply, true)
  const forged = buildPlan({ ...defaultOptions(), decisions: { 'ch:general': 'reuse:' + ids(901) } }, emptySnapshot)
  assert.deepEqual(forged.items.find(item => item.key === 'ch:general')!.blocked, ['decision_invalid'])

  // Duplicate exact names need a decision.
  const duplicate = buildPlan(defaultOptions(), { ...emptySnapshot, roles: [
    { id: ids(1), name: '🍡 Member', position: 1, managed: false }, { id: ids(2), name: '🍡 Member', position: 2, managed: false }] })
  assert.equal(duplicate.items.find(item => item.key === 'role:member')!.status, 'duplicate')

  // Without Manage Roles, roles and read-only channels are blocked; skipping them makes the plan valid.
  const limited = { ...emptySnapshot, shared: (permissionBit.MANAGE_CHANNELS | permissionBit.VIEW_CHANNEL | permissionBit.SEND_MESSAGES).toString() }
  const blocked = buildPlan(defaultOptions(), limited)
  assert.ok(blocked.items.find(item => item.key === 'role:admin')!.blocked.includes('manage_roles'))
  assert.ok(blocked.items.find(item => item.key === 'ch:rules')!.blocked.includes('read_only_permissions'))
  assert.equal(blocked.canApply, false)
  const skipped = Object.fromEntries(blocked.items.filter(item => item.blocked.length).map(item => [item.key, 'skip']))
  assert.equal(buildPlan({ ...defaultOptions(), decisions: skipped }, limited).canApply, true)

  // Skipping a category blocks its channels.
  const noCategory = buildPlan({ ...defaultOptions(), decisions: { 'cat:welcome': 'skip' } }, emptySnapshot)
  assert.ok(noCategory.items.find(item => item.key === 'ch:rules')!.blocked.includes('parent_unavailable'))
})

test('limits stop a plan that would exceed Discord caps', () => {
  const channels = Array.from({ length: 495 }, (_, index) => ({ id: String(1300000000000000000n + BigInt(index)), name: 'c' + index, type: 0, parentId: null }))
  const plan = buildPlan(defaultOptions(), { ...emptySnapshot, channels })
  assert.ok(plan.limits.overflow.includes('channels'))
  assert.equal(plan.canApply, false)
  const roles = Array.from({ length: 249 }, (_, index) => ({ id: String(1400000000000000000n + BigInt(index)), name: 'r' + index, position: index, managed: false }))
  assert.ok(buildPlan(defaultOptions(), { ...emptySnapshot, roles }).limits.overflow.includes('roles'))
})

test('the fingerprint changes when the server changes', () => {
  const a = buildPlan(defaultOptions(), emptySnapshot).fingerprint
  assert.equal(buildPlan(defaultOptions(), emptySnapshot).fingerprint, a)
  assert.notEqual(buildPlan(defaultOptions(), { ...emptySnapshot, features: ['COMMUNITY'] }).fingerprint, a)
})

test('a stored "create" choice never duplicates an item that now matches exactly', () => {
  const first = buildPlan({ ...defaultOptions(), decisions: { 'ch:general': 'create' } }, { ...emptySnapshot, channels: [{ id: '1500000000000000001', name: 'general', type: 0, parentId: null }] })
  assert.equal(first.items.find(item => item.key === 'ch:general')!.action, 'create')
  const category = { id: '1500000000000000002', name: first.items.find(item => item.key === 'cat:general')!.name, type: 4, parentId: null }
  const general = { id: '1500000000000000003', name: first.items.find(item => item.key === 'ch:general')!.name, type: 0, parentId: category.id }
  const second = buildPlan({ ...defaultOptions(), decisions: { 'ch:general': 'create', 'cat:general': 'create' } }, { ...emptySnapshot, channels: [category, general] })
  assert.equal(second.items.find(item => item.key === 'ch:general')!.action, 'reuse')
  assert.equal(second.items.find(item => item.key === 'cat:general')!.action, 'reuse')
})

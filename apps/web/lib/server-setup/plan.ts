import templateData from './templates.json'
import { looseKey, resolveName, styles, separators, type Locale, type NameIssue, type NameKind, type NameWarning, type Tier } from './names'

// Pure dry-run planner: template + style + a snapshot of the server -> the exact list of changes.
// The browser uses it with an empty snapshot for the preview, and the API runs it again against
// Discord before anything is written, so the client can never decide what gets created.

export const limits = { channels: 500, perCategory: 50, roles: 250 } as const
export const maxOverrides = 60

const bit = (n: number) => 1n << BigInt(n)
export const permissionBit = {
  KICK_MEMBERS: bit(1), BAN_MEMBERS: bit(2), ADMINISTRATOR: bit(3), MANAGE_CHANNELS: bit(4), ADD_REACTIONS: bit(6),
  VIEW_AUDIT_LOG: bit(7), VIEW_CHANNEL: bit(10), SEND_MESSAGES: bit(11), MANAGE_MESSAGES: bit(13), EMBED_LINKS: bit(14),
  ATTACH_FILES: bit(15), READ_MESSAGE_HISTORY: bit(16), CONNECT: bit(20), SPEAK: bit(21), MANAGE_ROLES: bit(28),
  USE_APPLICATION_COMMANDS: bit(31), SEND_MESSAGES_IN_THREADS: bit(38), MODERATE_MEMBERS: bit(40),
} as const
export type PermissionName = keyof typeof permissionBit
export const readOnlyDeny = permissionBit.SEND_MESSAGES | permissionBit.SEND_MESSAGES_IN_THREADS
export const readOnlyRequired = permissionBit.MANAGE_ROLES | permissionBit.VIEW_CHANNEL | readOnlyDeny

type TemplateChannel = { key: string; type: string; names: Record<Locale, string>; short?: Record<Locale, string>; emoji: string; readOnly?: boolean; integration?: string }
type TemplateRole = { key: string; names: Record<Locale, string>; color: string; permissions: string[] }
export type Template = {
  id: string; labels: Record<Locale, string>; description: Record<Locale, string>; roles: TemplateRole[]
  categories: { key: string; names: Record<Locale, string>; channels: TemplateChannel[] }[]
}
export const templates = templateData.templates as Template[]

export type SetupOptions = {
  templateId: string; styleId: string; tier: Tier; separator: string; blanks: boolean
  nameLength: 'full' | 'short'; locale: Locale
  overrides: Record<string, string>; decisions: Record<string, string>
}

export type SnapshotChannel = { id: string; name: string; type: number; parentId: string | null }
export type SnapshotRole = { id: string; name: string; position: number; managed: boolean }
export type Snapshot = {
  features: string[]; channels: SnapshotChannel[]; roles: SnapshotRole[]
  // Permissions both the signed-in member and Prism hold in the server (bitwise AND), as a decimal string.
  shared: string
}
export const emptySnapshot: Snapshot = { features: [], channels: [], roles: [], shared: ((1n << 64n) - 1n).toString() }

export type ItemStatus = 'create' | 'reuse' | 'similar' | 'duplicate' | 'blocked'
export type ItemAction = 'create' | 'reuse' | 'skip'
export type BlockReason = 'manage_channels' | 'manage_roles' | 'read_only_permissions' | 'role_permissions' | 'parent_unavailable' | 'decision_invalid'
export type ItemNote = 'announcement_as_text' | 'forum_as_text' | 'existing_unchanged' | 'live_alerts' | 'name_fallback'

export type PlanItem = {
  key: string; kind: NameKind; discordType: number | null; parentKey: string | null
  base: string; name: string; fallback: boolean; issues: NameIssue[]; warnings: NameWarning[]; overridden: boolean
  status: ItemStatus; action: ItemAction; existingId: string | null
  candidates: { id: string; name: string }[]; needsDecision: boolean; blocked: BlockReason[]; notes: ItemNote[]
  readOnly: boolean; color: string | null; permissions: PermissionName[]
}

export type Plan = {
  items: PlanItem[]
  counts: { create: number; reuse: number; skip: number; blocked: number; undecided: number }
  limits: { channels: { current: number; adding: number; max: number }; roles: { current: number; adding: number; max: number }; overflow: string[] }
  canApply: boolean
  fingerprint: string
}

const familyOf = (type: number) => (type === 2 || type === 13 ? 'voice' : type === 4 ? 'category' : 'text')

function fnv(text: string) {
  let hash = 0x811c9dc5
  for (let index = 0; index < text.length; index++) {
    hash ^= text.charCodeAt(index)
    hash = Math.imul(hash, 0x01000193) >>> 0
  }
  return hash.toString(16).padStart(8, '0')
}

export function parseOptions(value: unknown): SetupOptions | null {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null
  const input = value as Record<string, unknown>
  const template = templates.find(item => item.id === input.templateId)
  const style = styles.find(item => item.id === input.styleId)
  const tier = input.tier === 'extended' ? 'extended' : input.tier === 'safe' ? 'safe' : null
  if (!template || !style || !tier || typeof input.blanks !== 'boolean' || (input.locale !== 'th' && input.locale !== 'en')
    || (input.nameLength !== 'full' && input.nameLength !== 'short') || typeof input.separator !== 'string') return null
  const allowed: string[] = tier === 'extended' ? [...separators.safe, ...separators.extended] : separators.safe
  if (!allowed.includes(input.separator)) return null
  const record = (raw: unknown, valid: (key: string, entry: string) => boolean) => {
    if (raw === undefined) return {}
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null
    const entries = Object.entries(raw as Record<string, unknown>)
    if (entries.length > maxOverrides) return null
    const out: Record<string, string> = {}
    for (const [key, entry] of entries) {
      if (typeof entry !== 'string' || !/^(cat|ch|role):[a-z0-9-]{1,40}$/.test(key) || !valid(key, entry)) return null
      out[key] = entry
    }
    return out
  }
  const overrides = record(input.overrides, (_, entry) => entry.length <= 100)
  const decisions = record(input.decisions, (_, entry) => /^(create|skip|reuse:[1-9]\d{16,19})$/.test(entry))
  if (!overrides || !decisions) return null
  return {
    templateId: template.id, styleId: style.id, tier, separator: input.separator, blanks: input.blanks,
    nameLength: input.nameLength, locale: input.locale, overrides, decisions,
  }
}

export function defaultOptions(locale: Locale = 'en'): SetupOptions {
  return { templateId: 'community', styleId: 'soft-prism', tier: 'safe', separator: '‧', blanks: false, nameLength: 'full', locale, overrides: {}, decisions: {} }
}

type Draft = Omit<PlanItem, 'status' | 'action' | 'existingId' | 'candidates' | 'needsDecision' | 'blocked'>

function drafts(template: Template, options: SetupOptions, community: boolean): Draft[] {
  const out: Draft[] = []
  const name = (key: string, kind: NameKind, base: string, emoji: string, index: number, voiceCategory = false) => resolveName({
    styleId: options.styleId, tier: options.tier, separator: options.separator, blanks: options.blanks,
    kind, base, emoji, index, voiceCategory, override: options.overrides[key] ?? null,
  })
  // Roles first, lowest first: Discord places each new role just above @everyone, so creating
  // Member, then Mod, then Admin leaves Admin highest and every new role below Prism's own role.
  const roles = [...template.roles].reverse()
  roles.forEach(role => {
    const index = template.roles.indexOf(role)
    const key = 'role:' + role.key
    const resolved = name(key, 'role', role.names[options.locale], '', index)
    const permissions = role.permissions.filter((item): item is PermissionName => item in permissionBit && item !== 'ADMINISTRATOR')
    out.push({ key, kind: 'role', discordType: null, parentKey: null, base: role.names[options.locale], ...resolved,
      notes: resolved.fallback ? ['name_fallback'] : [], readOnly: false, color: role.color, permissions })
  })
  template.categories.forEach((category, categoryIndex) => {
    const key = 'cat:' + category.key
    const voiceCategory = category.channels.every(channel => channel.type === 'voice')
    const resolved = name(key, 'category', category.names[options.locale], '', categoryIndex, voiceCategory)
    out.push({ key, kind: 'category', discordType: 4, parentKey: null, base: category.names[options.locale], ...resolved,
      notes: resolved.fallback ? ['name_fallback'] : [], readOnly: false, color: null, permissions: [] })
    category.channels.forEach((channel, channelIndex) => {
      const notes: ItemNote[] = []
      let kind = channel.type as NameKind
      if (kind === 'announcement' && !community) { kind = 'text'; notes.push('announcement_as_text') }
      if (kind === 'forum' && !community) { kind = 'text'; notes.push('forum_as_text') }
      if (channel.integration === 'live-alerts') notes.push('live_alerts')
      const base = options.nameLength === 'short' && channel.short ? channel.short[options.locale] : channel.names[options.locale]
      const itemKey = 'ch:' + channel.key
      const resolved = name(itemKey, kind, base, channel.emoji, channelIndex)
      if (resolved.fallback) notes.push('name_fallback')
      out.push({ key: itemKey, kind, discordType: { text: 0, voice: 2, announcement: 5, forum: 15 }[kind as 'text'] ?? 0,
        parentKey: key, base, ...resolved, notes, readOnly: !!channel.readOnly, color: null, permissions: [] })
    })
  })
  return out
}

export function buildPlan(options: SetupOptions, snapshot: Snapshot): Plan {
  const template = templates.find(item => item.id === options.templateId) ?? templates[0]!
  const shared = BigInt(snapshot.shared)
  const has = (bits: bigint) => (shared & bits) === bits
  const community = snapshot.features.includes('COMMUNITY')
  const resolved = new Map<string, PlanItem>()
  const items: PlanItem[] = []

  for (const draft of drafts(template, options, community)) {
    const blocked: BlockReason[] = []
    let exact: { id: string; name: string }[]
    let loose: { id: string; name: string }[]
    if (draft.kind === 'role') {
      const pool = snapshot.roles.filter(role => !role.managed && role.position > 0)
      exact = pool.filter(role => role.name === draft.name)
      loose = pool.filter(role => role.name !== draft.name && looseKey(role.name) === looseKey(draft.base) && looseKey(draft.base) !== '')
    } else {
      const family = draft.kind === 'category' ? 'category' : draft.kind === 'voice' ? 'voice' : 'text'
      const parent = draft.parentKey ? resolved.get(draft.parentKey) : null
      const parentId = parent ? (parent.action === 'reuse' ? parent.existingId : undefined) : null
      const pool = snapshot.channels.filter(channel => familyOf(channel.type) === family)
      exact = pool.filter(channel => channel.name === draft.name && (parentId === undefined ? false : channel.parentId === parentId))
      loose = pool.filter(channel => !exact.includes(channel) && (channel.name === draft.name || (looseKey(channel.name) === looseKey(draft.base) && looseKey(draft.base) !== '')))
      if (parent && parent.action !== 'reuse' && (parent.action === 'skip' || parent.blocked.length)) blocked.push('parent_unavailable')
    }
    const candidates = [...exact, ...loose].map(({ id, name }) => ({ id, name }))
    const status: ItemStatus = exact.length === 1 ? 'reuse' : exact.length > 1 ? 'duplicate' : loose.length ? 'similar' : 'create'
    const needsDecision = status === 'duplicate' || status === 'similar'
    const decision = options.decisions[draft.key]
    let action: ItemAction = status === 'reuse' ? 'reuse' : 'create'
    let existingId = status === 'reuse' ? exact[0]!.id : null
    if (decision === 'skip') { action = 'skip'; existingId = null }
    // "Create anyway" only applies to a suggested match; an exact match is always reused so a re-run never duplicates.
    else if (decision === 'create' && needsDecision) { action = 'create'; existingId = null }
    else if (decision?.startsWith('reuse:')) {
      const id = decision.slice(6)
      if (candidates.some(candidate => candidate.id === id)) { action = 'reuse'; existingId = id }
      else blocked.push('decision_invalid')
    }
    if (action === 'create') {
      if (draft.kind === 'role') {
        if (!has(permissionBit.MANAGE_ROLES)) blocked.push('manage_roles')
        const mask = draft.permissions.reduce((value, name) => value | permissionBit[name], 0n)
        if (!has(mask)) blocked.push('role_permissions')
      } else {
        if (!has(permissionBit.MANAGE_CHANNELS)) blocked.push('manage_channels')
        if (draft.readOnly && !has(readOnlyRequired)) blocked.push('read_only_permissions')
      }
    }
    const notes = [...draft.notes, ...(action === 'reuse' ? ['existing_unchanged' as const] : [])]
    const item: PlanItem = {
      ...draft, notes, status: blocked.length && action !== 'skip' ? 'blocked' : status, action, existingId, candidates,
      needsDecision: needsDecision && !(decision === 'skip' || decision === 'create' || (decision?.startsWith('reuse:') && action === 'reuse')), blocked: action === 'skip' ? [] : [...new Set(blocked)],
    }
    resolved.set(item.key, item)
    items.push(item)
  }

  const creating = items.filter(item => item.action === 'create' && !item.blocked.length)
  const newChannels = creating.filter(item => item.kind !== 'role').length
  const newRoles = creating.filter(item => item.kind === 'role').length
  const overflow: string[] = []
  if (snapshot.channels.length + newChannels > limits.channels) overflow.push('channels')
  if (snapshot.roles.length + newRoles > limits.roles) overflow.push('roles')
  for (const category of items.filter(item => item.kind === 'category' && item.action !== 'skip')) {
    const existing = category.action === 'reuse' ? snapshot.channels.filter(channel => channel.parentId === category.existingId).length : 0
    const adding = creating.filter(item => item.parentKey === category.key).length
    if (existing + adding > limits.perCategory) overflow.push('category:' + category.key)
  }
  const counts = {
    create: creating.length, reuse: items.filter(item => item.action === 'reuse' && !item.blocked.length).length,
    skip: items.filter(item => item.action === 'skip').length, blocked: items.filter(item => item.blocked.length && item.action !== 'skip').length,
    undecided: items.filter(item => item.needsDecision).length,
  }
  const fingerprint = fnv(JSON.stringify([options.templateId, options.locale, items.map(item =>
    [item.key, item.action, item.existingId, item.name, item.discordType, item.blocked.join(','), item.readOnly])]))
  return {
    items, counts,
    limits: { channels: { current: snapshot.channels.length, adding: newChannels, max: limits.channels },
      roles: { current: snapshot.roles.length, adding: newRoles, max: limits.roles }, overflow },
    canApply: counts.blocked === 0 && counts.undecided === 0 && overflow.length === 0 && counts.create + counts.reuse > 0,
    fingerprint,
  }
}

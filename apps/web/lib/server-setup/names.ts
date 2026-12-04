import glyphData from './glyphs.json'
import styleData from './styles.json'

// Pure name rules shared by the Server setup preview (browser) and the API (server).
// Nothing here talks to Discord: the API re-runs these rules before every write.

export type Tier = 'safe' | 'extended'
export type NameKind = 'category' | 'text' | 'voice' | 'announcement' | 'forum' | 'role'
export type Locale = 'th' | 'en'
export type NameIssue = 'empty' | 'too_long' | 'forbidden' | 'experimental_blank'
export type NameWarning = 'sidebar_truncation' | 'outside_whitelist' | 'rare_glyph'

export const nameLimit = 100
export const sidebarWarningLength = 25

export const glyphs = {
  emoji: new Set(glyphData.emoji),
  safe: new Set(glyphData.safeSymbols),
  extended: new Set(glyphData.extendedSymbols),
  blanks: new Set(glyphData.experimentalBlanks),
}
export const separators = glyphData.separators
export const styles = styleData.styles
export const spectrum = styleData.spectrum
export type StyleId = (typeof styles)[number]['id']

// Text-like channels: Discord lowercases these and turns spaces into dashes.
export const textLike = (kind: NameKind) => kind === 'text' || kind === 'announcement' || kind === 'forum'

const forbiddenPattern = /[‍︎️⃣\u{1f1e6}-\u{1f1ff}\u{1f3fb}-\u{1f3ff}\u{e0020}-\u{e007f}\x00-\x1f\x7f​⁠­‪-‮⁦-⁩]|<a?:\w+:\d+>/u
const plainPattern = /^[\p{L}\p{M}\p{N} _'.-]$/u
// Decorative letters such as ʚ ɞ ୨ ୧ are Unicode letters or digits, so the glyph lists win.
const isPlain = (char: string) => !glyphs.extended.has(char) && !glyphs.blanks.has(char) && plainPattern.test(char)

export function allowedGlyph(char: string, tier: Tier) {
  return glyphs.emoji.has(char) || glyphs.safe.has(char) || (tier === 'extended' && glyphs.extended.has(char))
}

// Applies the documented Discord behaviour for text channels (lower case, spaces to dashes).
// The API still compares the name Discord returns with this value and reports any difference.
export function normalizeName(name: string, kind: NameKind) {
  const trimmed = name.normalize('NFC').trim().replace(/\s+/gu, ' ')
  return textLike(kind) ? trimmed.toLowerCase().replace(/ /g, '-') : trimmed
}

// A name with no decoration at all: letters, marks, digits and the plain separators only.
export function plainName(base: string, kind: NameKind) {
  const cleaned = [...base.normalize('NFC')].filter(char => isPlain(char) || char === ' ').join('').trim().replace(/\s+/gu, ' ')
  return normalizeName(cleaned || (kind === 'role' ? 'role' : kind === 'category' ? 'category' : 'channel'), kind).slice(0, nameLimit)
}

export type NameCheck = { issues: NameIssue[]; warnings: NameWarning[]; length: number }

// Hard issues force the plain fallback; warnings are shown in the preview but do not block.
export function checkName(name: string, options: { tier: Tier; blanks?: boolean }): NameCheck {
  const issues: NameIssue[] = []
  const warnings = new Set<NameWarning>()
  if (!name.trim()) issues.push('empty')
  if (name.length > nameLimit) issues.push('too_long')
  if (forbiddenPattern.test(name)) issues.push('forbidden')
  for (const char of name) {
    if (char === ' ' || isPlain(char)) continue
    if (glyphs.blanks.has(char)) {
      if (!options.blanks) issues.push('experimental_blank')
      continue
    }
    if (glyphs.extended.has(char)) warnings.add(options.tier === 'extended' ? 'rare_glyph' : 'outside_whitelist')
    else if (!allowedGlyph(char, options.tier)) warnings.add('outside_whitelist')
  }
  if (name.length > sidebarWarningLength) warnings.add('sidebar_truncation')
  return { issues: [...new Set(issues)], warnings: [...warnings], length: name.length }
}

export type FormatInput = {
  styleId: string; tier: Tier; separator: string; blanks: boolean
  kind: NameKind; base: string; emoji: string; index: number; voiceCategory?: boolean
}

function pick<T>(list: readonly T[] | undefined, index: number, fallback: T) {
  return list?.length ? list[index % list.length] ?? fallback : fallback
}

// Builds the decorated name from the style patterns in styles.json.
export function formatName(input: FormatInput) {
  const style = styles.find(item => item.id === input.styleId) ?? styles[0]!
  const tier = style.tiers[input.tier] as Record<string, unknown>
  const list = (key: string) => (Array.isArray(tier[key]) ? tier[key] as string[] : undefined)
  const allowedSeparators: string[] = input.tier === 'extended' ? [...separators.safe, ...separators.extended] : separators.safe
  const separator = allowedSeparators.includes(input.separator) ? input.separator : style.separator[input.tier]
  const voiceLike = input.kind === 'voice'
  const pattern = String(tier[input.kind === 'category' ? 'category' : input.kind === 'role' ? 'role' : voiceLike ? 'voice' : 'text'] ?? '{name}')
  const sep = input.blanks && textLike(input.kind) ? 'ㅤ' + separator + 'ㅤ' : separator
  const frame = input.kind === 'role' ? pick(list('roleFrames'), input.index, '') : pick(list('frames'), input.index, '')
  const tokens: Record<string, string> = {
    name: input.base, NAME: input.kind === 'category' ? input.base.toLocaleUpperCase('en') : input.base,
    emoji: input.emoji, sep,
    frame: input.kind === 'category' && input.voiceCategory ? String(tier.voiceFrame ?? frame) : frame,
    trail: pick(voiceLike ? list('voiceTrails') : list('trails'), input.index, ''),
    spectrum: pick(spectrum, input.index, ''),
    catEmoji: pick(list('catEmoji'), input.index, ''),
    roleEmoji: pick(list('roleEmoji'), input.index, ''),
  }
  const filled = pattern.replace(/\{(\w+)\}/g, (_, token: string) => tokens[token] ?? '')
  return normalizeName(filled, input.kind)
}

// Final name for one item: the user's override or the styled name, falling back to a plain name
// whenever the result breaks a hard rule. Never throws, so one bad name cannot stop a whole run.
export function resolveName(input: FormatInput & { override?: string | null }) {
  const requested = input.override?.trim() ? normalizeName(input.override, input.kind) : formatName(input)
  const check = checkName(requested, { tier: input.tier, blanks: input.blanks })
  if (!check.issues.length) return { name: requested, fallback: false, issues: [] as NameIssue[], warnings: check.warnings, overridden: !!input.override?.trim() }
  const name = plainName(input.base, input.kind)
  return { name, fallback: true, issues: check.issues, warnings: checkName(name, { tier: 'safe' }).warnings, overridden: !!input.override?.trim() }
}

// Loose key used to suggest (never auto-apply) a match with an existing channel or role.
export function looseKey(name: string) {
  return [...name.normalize('NFC').toLowerCase()].filter(char => isPlain(char) && /[\p{L}\p{N}]/u.test(char)).join('')
}

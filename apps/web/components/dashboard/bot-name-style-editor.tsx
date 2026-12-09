'use client'

import type { CSSProperties, FormEvent } from 'react'
import { localize, type Locale } from '@/lib/i18n'
import { botNameEffects, botNameFonts, parseBotNameStyle, sameBotNameStyle, type BotNameStyle } from '@/lib/dashboard/bot-name-style'

const defaultColor = '#F2F2F2'
const accentColor = '#8EA8FF'
type ColorField = 'primary' | 'secondary'
type NameDraft = { fontId: number; effectId: number; primary: string; secondary: string }

function asHex(color: number) {
  return '#' + color.toString(16).toUpperCase().padStart(6, '0')
}

function parseHex(value: string) {
  return /^#?[a-f\d]{6}$/i.test(value.trim()) ? Number.parseInt(value.trim().replace(/^#/, ''), 16) : null
}

export function botNameDraft(style: BotNameStyle | null): NameDraft {
  const [primary, secondary] = style?.colors ?? []
  return {
    fontId: style?.fontId ?? 11,
    effectId: style?.effectId ?? 1,
    primary: primary === undefined ? defaultColor : asHex(primary),
    secondary: secondary !== undefined ? asHex(secondary)
      : style && primary !== undefined && botNameEffects.some(effect => effect.id === style.effectId && effect.twoColors) ? asHex(primary) : accentColor,
  }
}

export function botNamePreview(draft: NameDraft): CSSProperties {
  const family = botNameFonts.find(font => font.id === draft.fontId)?.family
  const primary = parseHex(draft.primary)
  const secondary = parseHex(draft.secondary)
  const color = primary === null ? defaultColor : asHex(primary)
  const accent = secondary === null ? accentColor : asHex(secondary)
  const style: CSSProperties = { color, fontFamily: family }
  switch (draft.effectId) {
    case 2:
    case 6:
      return { ...style, color: 'transparent', backgroundImage: `linear-gradient(100deg, ${color}, ${accent})`, backgroundClip: 'text',
        filter: draft.effectId === 6 ? `drop-shadow(0 0 4px ${color}75)` : undefined }
    case 3:
      return { ...style, textShadow: `0 0 5px ${color}, 0 0 14px ${color}A0` }
    case 4:
      return { ...style, WebkitTextStroke: '1px #131521', paintOrder: 'stroke fill' }
    case 5:
      return { ...style, color: '#F7F7FB', textShadow: `2px 2px 0 ${color}` }
    default:
      return style
  }
}

export function BotNameStyleEditor({ locale, name, draft, saved, busy, onChange, onSave }: {
  locale: Locale; name: string; draft: NameDraft; saved: BotNameStyle | null; busy: boolean
  onChange: (draft: NameDraft) => void; onSave: (style: BotNameStyle | null) => void
}) {
  const t = (th: string, en: string) => localize(locale, th, en)
  const effect = botNameEffects.find(item => item.id === draft.effectId)
  const shades: { field: ColorField; label: string; fallback: string }[] = [
    { field: 'primary', label: t('สีชื่อหลัก', 'Primary name color'), fallback: defaultColor },
  ]
  if (effect?.twoColors) shades.push({ field: 'secondary', label: t('สีชื่อรอง', 'Secondary name color'), fallback: accentColor })
  // Discord may return a single shade for a gradient. Keep it unchanged until the user edits the style.
  const baseline = botNameDraft(saved)
  const unchanged = draft.fontId === baseline.fontId && draft.effectId === baseline.effectId
    && shades.every(({ field }) => parseHex(baseline[field]) === parseHex(draft[field]))
  const keepOneShade = saved?.effectId === draft.effectId && saved.colors.length === 1
    && parseHex(baseline.secondary) === parseHex(draft.secondary)
  const colors = (keepOneShade ? shades.slice(0, 1) : shades).map(({ field }) => parseHex(draft[field]))
  const style = parseBotNameStyle({ fontId: draft.fontId, effectId: draft.effectId, colors })
  const invalid = shades.some(({ field }) => parseHex(draft[field]) === null)

  const canSave = !!style && (!saved || (!unchanged && !sameBotNameStyle(style, saved)))

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (canSave) onSave(style)
  }

  return (
    <form onSubmit={submit} className="min-w-0 rounded-xl border border-white/10 p-4">
      <fieldset disabled={busy} className="grid min-w-0 gap-3">
        <legend className="mb-1 text-sm font-semibold">{t('รูปแบบชื่อบอท', 'Bot name style')}</legend>
        <div className="grid gap-3 sm:grid-cols-2">
          <label className="grid min-w-0 gap-1 text-sm">
            {t('ฟอนต์ชื่อ', 'Name font')}
            <select className="field min-h-11 w-full" value={draft.fontId} onChange={event => onChange({ ...draft, fontId: Number(event.target.value) })}>
              {botNameFonts.map(font => <option key={font.id} value={font.id}>{font.label}</option>)}
            </select>
          </label>
          <label className="grid min-w-0 gap-1 text-sm">
            {t('เอฟเฟกต์ชื่อ', 'Name effect')}
            <select className="field min-h-11 w-full" value={draft.effectId} onChange={event => onChange({ ...draft, effectId: Number(event.target.value) })}>
              {botNameEffects.map(item => <option key={item.id} value={item.id}>{item.label}</option>)}
            </select>
          </label>
        </div>
        <div className="grid gap-3 sm:grid-cols-2">
          {shades.map(({ field, label, fallback }) => {
            const color = parseHex(draft[field])
            return (
              <div key={field} className="grid min-w-0 gap-1 text-sm">
                <label htmlFor={`bot-hex-${field}`}>{label}</label>
                <div className="grid min-w-0 grid-cols-[3rem_minmax(0,1fr)] gap-2">
                  <input type="color" className="field h-11 w-full cursor-pointer px-1" aria-label={t(`เลือก${label}`, `Pick ${label.toLowerCase()}`)}
                    value={color === null ? fallback : asHex(color)} onChange={event => onChange({ ...draft, [field]: event.target.value.toUpperCase() })} />
                  <input id={`bot-hex-${field}`} className="field min-h-11 w-full min-w-0 font-mono" value={draft[field]} spellCheck={false} maxLength={32}
                    aria-invalid={color === null || undefined} onChange={event => onChange({ ...draft, [field]: event.target.value })} />
                </div>
              </div>
            )
          })}
        </div>
        <div className="min-w-0 rounded-lg bg-[#111214] px-3 py-2 lg:hidden">
          <span className="block min-w-0 break-words text-base font-semibold" style={botNamePreview(draft)}>{name}</span>
        </div>
        {invalid && <p className="text-xs text-amber-200" role="status">{t('ใส่รหัส HEX 6 หลัก เช่น #8EA8FF', 'Enter six HEX digits, such as #8EA8FF.')}</p>}
        <div className="flex flex-wrap gap-2">
          <button type="submit" className="button button-primary min-h-11" disabled={!canSave}>
            {t('บันทึกรูปแบบชื่อ', 'Save name style')}
          </button>
          <button type="button" className="button min-h-11" disabled={!saved && unchanged}
            onClick={() => saved ? onSave(null) : onChange(botNameDraft(null))}>
            {t('ใช้รูปแบบเริ่มต้น', 'Use default style')}
          </button>
        </div>
      </fieldset>
    </form>
  )
}

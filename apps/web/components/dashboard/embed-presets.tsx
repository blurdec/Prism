'use client'

import { useLocale } from '@/components/i18n/locale-provider'
import { localize } from '@/lib/i18n'
import { ChevronDown } from 'lucide-react'
import { useId, useState } from 'react'
import { embedStarters, parsePresetChange, type EmbedPreset } from '@/lib/embeds/presets'
import type { EmbedTemplateSettings } from '@/lib/embeds/template'
import { errorText, Notice, send, useDashboardData, type Result } from './form-kit'

const endpoint = '/api/dashboard/embed-presets'
type PresetList = { presets: EmbedPreset[] }

export function EmbedPresets({ guildId, settings, onApply }: {
  guildId: string; settings: EmbedTemplateSettings; onApply: (settings: EmbedTemplateSettings) => void
}) {
  const locale = useLocale()
  const t = (th: string, en: string) => localize(locale, th, en)
  const id = useId()
  const [reload, setReload] = useState(0)
  const [selected, setSelected] = useState('')
  const [name, setName] = useState('')
  const [undo, setUndo] = useState<EmbedTemplateSettings | null>(null)
  const [busy, setBusy] = useState(false)
  const [confirm, setConfirm] = useState(false)
  const [result, setResult] = useState<Result>(null)
  const { data, error, setData } = useDashboardData<PresetList>(endpoint + '?' + new URLSearchParams({ guildId }), reload)
  const presets = [...embedStarters, ...(data?.presets ?? [])]
  const active = presets.find(item => item.id === selected)
  const custom = data?.presets.find(item => item.id === selected)

  async function save() {
    const change = parsePresetChange({ action: 'save', name, ...settings })
    if (!change || busy) return
    setBusy(true)
    setResult(null)
    try {
      const { preset } = await send<{ preset: EmbedPreset }>(endpoint, 'POST', guildId, change)
      setData(current => ({ presets: [...(current?.presets ?? []), preset] }))
      setSelected(preset.id)
      setName('')
      setResult({ tone: 'ok', text: 'Custom template saved.' })
    } catch (cause) {
      setResult({ tone: 'error', text: errorText(cause, 'Could not save the template.') })
    } finally { setBusy(false) }
  }

  async function remove() {
    if (!custom || busy) return
    setBusy(true)
    setConfirm(false)
    setResult(null)
    try {
      await send(endpoint, 'POST', guildId, { action: 'delete', id: custom.id })
      setData(current => ({ presets: current?.presets.filter(item => item.id !== custom.id) ?? [] }))
      setSelected('')
      setResult({ tone: 'ok', text: 'Custom template removed.' })
    } catch (cause) {
      setResult({ tone: 'error', text: errorText(cause, 'Could not remove the template.') })
    } finally { setBusy(false) }
  }

  return <details className="fui-editor-disclosure min-w-0 rounded-lg border border-white/10 px-3 pb-2">
    <summary>{t('เริ่มจากเทมเพลต', 'Start from a template')}<ChevronDown size={16} aria-hidden /></summary>
    <div className="grid min-w-0 gap-3">
      <div className="grid gap-1 text-sm">
        <label htmlFor={id + '-template'}>{t('เทมเพลต', 'Template')}</label>
        <select id={id + '-template'} className="field min-h-11 w-full" value={selected} onChange={event => {
          setSelected(event.target.value); setConfirm(false)
        }}>
          <option value="">{t('เลือกเทมเพลต', 'Choose a template')}</option>
          <optgroup label={t('เทมเพลตตัวอย่าง', 'Starter templates')}>{embedStarters.map(item => <option key={item.id} value={item.id}>{item.name}</option>)}</optgroup>
          {!!data?.presets.length && <optgroup label={t('เทมเพลตของเซิร์ฟเวอร์', 'Server templates')}>{data.presets.map(item => <option key={item.id} value={item.id}>{item.name}</option>)}</optgroup>}
        </select>
      </div>
      <p className="muted text-xs">{t('เมื่อใช้เทมเพลต ข้อความและสีขอบในแบบร่างจะเปลี่ยนตามเทมเพลต', 'Applying a template replaces the text and accent in this draft. The destination channel stays selected.')}</p>
      <div className="flex flex-wrap gap-2">
        <button type="button" className="button min-h-11" disabled={!active || busy} onClick={() => {
          if (active) { setUndo(settings); onApply(active); setResult(null) }
        }}>{t('ใช้เทมเพลต', 'Apply template')}</button>
        {undo && <button type="button" className="button min-h-11" onClick={() => { onApply(undo); setUndo(null) }}>{t('ย้อนกลับ', 'Undo template')}</button>}
        {custom && <button type="button" className="button min-h-11" disabled={busy}
          onClick={() => confirm ? void remove() : setConfirm(true)}>{confirm ? 'Confirm removal' : 'Remove template'}</button>}
      </div>
      {error ? <div className="grid gap-2"><Notice tone="error">{error}</Notice>
        <button type="button" className="button min-h-11 w-fit" onClick={() => setReload(value => value + 1)}>{t('โหลดเทมเพลตอีกครั้ง', 'Reload templates')}</button>
      </div> : !data ? <p className="muted text-sm" role="status">{t('กำลังโหลดเทมเพลตเซิร์ฟเวอร์…', 'Loading server templates…')}</p> : <>
        <label className="grid gap-1 text-sm">{t('ชื่อเทมเพลตใหม่', 'New template name')}
          <input className="field min-h-11 w-full" value={name} onChange={event => setName(event.target.value)} maxLength={60} />
        </label>
        <button type="button" className="button min-h-11 w-fit" disabled={busy || !parsePresetChange({ action: 'save', name, ...settings })}
          onClick={() => void save()}>{t('บันทึกแบบร่างเป็นเทมเพลต', 'Save draft as template')}</button>
      </>}
      {result && <Notice tone={result.tone}>{result.text}</Notice>}
    </div>
  </details>
}

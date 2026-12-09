'use client'

import { ChevronDown } from 'lucide-react'
import { useState } from 'react'
import { localize, type Locale } from '@/lib/i18n'
import { exportEmbedJson, importEmbedJson, maxEmbedJsonLength } from '@/lib/embeds/json'
import type { NotificationTemplate } from '@/lib/notifications/template'

export function EmbedJsonPanel({ locale, template, onApply }: {
  locale: Locale; template: NotificationTemplate; onApply: (value: NotificationTemplate) => void
}) {
  const [input, setInput] = useState('')
  const [result, setResult] = useState<'invalid' | 'applied' | 'copied' | 'ready' | null>(null)
  const t = (th: string, en: string) => localize(locale, th, en)
  const json = exportEmbedJson(template)

  function apply() {
    const parsed = importEmbedJson(input)
    if (!parsed) {
      setResult('invalid')
      return
    }
    onApply(parsed)
    setResult('applied')
  }

  async function copy() {
    if (!json) return
    try {
      await navigator.clipboard.writeText(json)
      setResult('copied')
    } catch {
      setInput(json)
      setResult('ready')
    }
  }

  return (
    <details className="fui-editor-disclosure min-w-0 rounded-lg border border-white/10 px-3">
      <summary>{t('นำเข้าและส่งออก JSON', 'Import and export JSON')}<ChevronDown size={16} aria-hidden /></summary>
      <div className="grid gap-3 pb-3">
        <label className="grid min-w-0 gap-1 text-sm">
          {t('JSON ของข้อความ', 'Message JSON')}
          <textarea className="field w-full resize-y font-mono" rows={5} maxLength={maxEmbedJsonLength} spellCheck={false}
            value={input} onChange={event => { setInput(event.target.value); setResult(null) }} />
        </label>
        <p className="muted text-xs">{t('รองรับข้อความและหนึ่ง Embed ที่มีหัวข้อ รายละเอียด และสี ใช้แล้วจะเปลี่ยนข้อความในตัวแก้ไข', 'Supports message text and one embed with a title, description and color. Import replaces the message in the editor.')}</p>
        <div className="flex flex-wrap gap-2">
          <button type="button" className="button min-h-11" disabled={!input.trim()} onClick={apply}>{t('ใช้กับตัวแก้ไข', 'Apply to editor')}</button>
          <button type="button" className="button min-h-11" disabled={!json} onClick={() => void copy()}>{t('คัดลอก JSON ปัจจุบัน', 'Copy current JSON')}</button>
        </div>
        {result === 'invalid' && <p role="alert" className="text-sm text-rose-200">{t('เปิด JSON นี้ไม่ได้ ตรวจรูปแบบและฟิลด์ที่รองรับ', 'Could not import this JSON. Check the format and supported fields.')}</p>}
        {result && result !== 'invalid' && <p role="status" className="text-sm text-cyan-100">{{
          applied: t('นำข้อความมาใส่ในตัวแก้ไขแล้ว', 'Message applied to the editor.'),
          copied: t('คัดลอก JSON แล้ว', 'JSON copied.'),
          ready: t('เลือกและคัดลอก JSON จากกล่องข้อความได้เลย', 'Select and copy the JSON from the text box.'),
        }[result]}</p>}
      </div>
    </details>
  )
}

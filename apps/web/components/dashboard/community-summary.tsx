'use client'

import { useState } from 'react'
import { Notice, errorText, send } from './form-kit'

type Locale = 'th' | 'en'
const copy = {
  th: {
    intro: 'สรุปกิจกรรม 7 วันล่าสุดเทียบกับ 7 วันก่อนหน้า Prism ส่งเฉพาะตัวเลขรวม ไม่ส่งชื่อ ไอดี หรือข้อความของสมาชิก',
    button: 'สร้างสรุป', busy: 'กำลังสรุป…', quiet: 'สรุปจากข้อมูลที่ Prism บันทึกไว้ (ไม่ได้ใช้ AI เพราะยังไม่มีกิจกรรม)',
    ai: 'สร้างด้วย AI จากตัวเลขรวม ตรวจตัวเลขในหน้าต่าง ๆ ก่อนตัดสินใจ', unconfigured: 'ยังไม่ได้ตั้งค่า AI Gateway สำหรับเว็บนี้ (ต้องรันบน Vercel หรือมี AI_GATEWAY_API_KEY)',
    failed: 'สร้างสรุปไม่สำเร็จ ลองใหม่อีกครั้ง',
  },
  en: {
    intro: 'A summary of the last 7 days compared with the 7 days before. Prism sends only totals: no member names, IDs or messages.',
    button: 'Create summary', busy: 'Summarising…', quiet: 'Written from Prism’s records (no AI used because there was no activity).',
    ai: 'Written by AI from the totals. Check the numbers on each page before acting on it.', unconfigured: 'AI Gateway is not set up for this site (it needs Vercel or AI_GATEWAY_API_KEY).',
    failed: 'Could not create the summary. Try again.',
  },
} as const

export function CommunitySummary({ guildId, locale }: { guildId: string; locale: Locale }) {
  const t = copy[locale]
  const [busy, setBusy] = useState(false)
  const [result, setResult] = useState<{ summary: string; generated: boolean } | null>(null)
  const [error, setError] = useState<string | null>(null)

  async function create() {
    if (busy) return
    setBusy(true)
    setError(null)
    try {
      setResult(await send<{ summary: string; generated: boolean }>('/api/dashboard/summary', 'POST', guildId, { locale }))
    } catch (cause) {
      const text = errorText(cause, t.failed)
      setError(text === 'ai_unconfigured' ? t.unconfigured : text)
    } finally { setBusy(false) }
  }

  return <div className="grid min-w-0 gap-3">
    <p className="muted text-sm">{t.intro}</p>
    <button type="button" className="button min-h-11 w-fit" onClick={() => void create()} disabled={busy} aria-busy={busy}>{busy ? t.busy : t.button}</button>
    {error && <Notice tone="error">{error}</Notice>}
    {result && <div className="grid gap-2" role="status">
      <p className="whitespace-pre-wrap break-words text-sm">{result.summary}</p>
      <p className="muted text-xs">{result.generated ? t.ai : t.quiet}</p>
    </div>}
  </div>
}

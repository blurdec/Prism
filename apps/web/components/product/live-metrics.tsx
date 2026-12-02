'use client'
import { useEffect, useState } from 'react'
import { useLocale } from '@/components/i18n/locale-provider'
import { copy } from '@/lib/product'
import type { StatusReport } from '@/lib/status/types'

export function LiveMetrics({ cards, docs }: { cards: number; docs: number }) {
  const locale = useLocale()
  const [latency, setLatency] = useState<number | 'unavailable' | null>(null)
  useEffect(() => {
    const abort = new AbortController()
    fetch('/api/status', { cache: 'no-store', signal: AbortSignal.any([abort.signal, AbortSignal.timeout(8000)]) })
      .then(async response => {
        if (!response.ok) throw new Error('Status unavailable')
        const { sample } = await response.json() as StatusReport
        const web = sample.services.web
        setLatency(typeof web.latencyMs === 'number' && (web.state === 'up' || web.state === 'degraded') ? web.latencyMs : 'unavailable')
      })
      .catch(() => { if (!abort.signal.aborted) setLatency('unavailable') })
    return () => abort.abort()
  }, [])
  return <dl className="product-metrics" aria-label={copy('ตัวเลขจากระบบ Prism', 'Prism by the numbers')[locale]}>
    <div><dt>{copy('การ์ดในสารานุกรม', 'Cards in the Codex')[locale]}</dt><dd>{cards}</dd></div>
    <div><dt>{copy('คำสั่งในคู่มือ', 'Documented commands')[locale]}</dt><dd>{docs}</dd></div>
    <div><dt>{copy('เวลาตอบกลับจากการตรวจเว็บ', 'Website probe latency')[locale]}</dt><dd aria-live="polite">{typeof latency === 'number' ? latency + ' ms' : latency === null ? '…' : copy('ไม่มีข้อมูล', 'Unavailable')[locale]}</dd></div>
  </dl>
}

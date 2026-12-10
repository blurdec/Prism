'use client'

import { useCallback, useEffect, useState } from 'react'
import { Check, X } from 'lucide-react'
import type { Locale } from '@/lib/i18n'

type Item = { id: string; guildId: string; guildName: string; userId: string; plan: 'monthly' | 'yearly'; days: number; amountSatang: number; slipAt: string | null; slip: string | null }

export function PaymentReview({ locale }: { locale: Locale }) {
  const t = (thai: string, english: string) => locale === 'th' ? thai : english
  const [items, setItems] = useState<Item[] | null>(null)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState('')

  const load = useCallback(async () => {
    const response = await fetch('/api/admin/payments', { cache: 'no-store' }).catch(() => null)
    const body = await response?.json().catch(() => null) as { orders?: Item[]; error?: string } | null
    if (!response?.ok || !body?.orders) return setError(body?.error ?? t('โหลดรายการไม่สำเร็จ', 'Could not load payments.'))
    setItems(body.orders)
  }, []) // eslint-disable-line react-hooks/exhaustive-deps -- t only reads the locale
  useEffect(() => { void load() }, [load])

  async function review(id: string, approve: boolean) {
    setBusy(id)
    setError('')
    const response = await fetch('/api/admin/payments', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ orderId: id, approve }) }).catch(() => null)
    const body = await response?.json().catch(() => null) as { error?: string } | null
    if (!response?.ok) setError(body?.error ?? t('บันทึกไม่สำเร็จ', 'Could not save.'))
    setBusy('')
    await load()
  }

  if (error && !items) return <p className="pp-error" role="alert">{error}</p>
  if (!items) return <p className="muted">{t('กำลังโหลด…', 'Loading…')}</p>
  return <section className="pp-review" aria-live="polite">
    {error && <p className="pp-error" role="alert">{error}</p>}
    {items.length === 0 ? <p className="pp-empty">{t('ไม่มีสลิปรอตรวจ', 'No slips waiting.')}</p> : items.map(item => <article key={item.id} className="pp-card pp-slip">
      {item.slip
        // eslint-disable-next-line @next/next/no-img-element -- an uploaded slip as a data URL
        ? <a href={item.slip} target="_blank" rel="noreferrer"><img src={item.slip} alt={t('สลิปโอนเงิน', 'Payment slip')} /></a>
        : <p className="muted">{t('ไม่มีรูป', 'No image')}</p>}
      <div>
        <h2>{item.guildName}</h2>
        <p className="pp-price"><b>฿{(item.amountSatang / 100).toFixed(2)}</b><span>{item.plan === 'yearly' ? t('รายปี', 'yearly') : t('รายเดือน', 'monthly')} · {item.days} {t('วัน', 'days')}</span></p>
        <p className="muted">{t('ส่งสลิป', 'Slip sent')} {item.slipAt ? new Date(item.slipAt).toLocaleString(locale === 'th' ? 'th-TH' : 'en-GB') : '—'}</p>
        <p className="m">SERVER {item.guildId} · USER {item.userId}</p>
        <div className="pp-actions">
          <button type="button" className="btn pri" disabled={busy === item.id} onClick={() => void review(item.id, true)}><Check aria-hidden="true" />{t('ยอดตรง อนุมัติ', 'Amount matches, approve')}</button>
          <button type="button" className="btn" disabled={busy === item.id} onClick={() => void review(item.id, false)}><X aria-hidden="true" />{t('ปฏิเสธ', 'Reject')}</button>
        </div>
      </div>
    </article>)}
  </section>
}

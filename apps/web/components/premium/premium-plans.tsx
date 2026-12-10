'use client'

import { useEffect, useId, useRef, useState } from 'react'
import { BarChart3, Check, CreditCard, Gem, Image as ImageIcon, Lock, Music, QrCode, Radio, Sparkles, Target, Timer, X } from 'lucide-react'
import Link from '@/components/i18n/link'
import type { Locale } from '@/lib/i18n'
import type { limits as Limits, premiumFeatures as Features, premiumPrice as Price } from '@/lib/premium/plans'

type Guild = { id: string; name: string; iconUrl: string | null }
type Billing = 'monthly' | 'yearly'
type Props = {
  locale: Locale; guilds: Guild[]; signedIn: boolean
  features: typeof Features; limits: typeof Limits; price: typeof Price; trialDays: number
}

const icons = { radio: Radio, target: Target, timer: Timer, gem: Gem, music: Music, image: ImageIcon, chart: BarChart3 } as const
const baht = (value: number) => '฿' + value.toLocaleString('en')

export function PremiumPlans({ locale, guilds, signedIn, features, limits, price, trialDays }: Props) {
  const th = locale === 'th'
  const t = (thai: string, english: string) => th ? thai : english
  const [billing, setBilling] = useState<Billing>('monthly')
  const [open, setOpen] = useState(false)
  const amount = billing === 'monthly' ? price.monthly : price.yearly
  const per = billing === 'monthly' ? t('/เดือน', '/month') : t('/ปี', '/year')
  const saving = Math.round((1 - price.yearly / (price.monthly * 12)) * 100)

  return <>
    <div className="pp-bill" role="radiogroup" aria-label={t('รอบการชำระ', 'Billing period')} data-on={billing}>
      <span className="pp-bill-pill" aria-hidden="true" />
      {(['monthly', 'yearly'] as const).map(option => <button key={option} type="button" role="radio" aria-checked={billing === option} onClick={() => setBilling(option)}>
        {option === 'monthly' ? t('รายเดือน', 'Monthly') : t('รายปี', 'Yearly')}
        {option === 'yearly' && <span className="pp-save">-{saving}%</span>}
      </button>)}
    </div>

    <div className="pp-grid">
      <section className="pp-card" aria-labelledby="pp-free">
        <p className="m">FREE</p>
        <h2 id="pp-free">{t('ฟรี', 'Free')}</h2>
        <p className="pp-price"><b>฿0</b><span>{t('ตลอดไป', 'forever')}</span></p>
        <p className="pp-note">{t('ทุกฟีเจอร์ที่ Prism มีวันนี้ ใช้ได้ไม่จำกัดเวลา', 'Every Prism feature available today, with no time limit.')}</p>
        <ul className="pp-list">
          <li><Check aria-hidden="true" />{t(`แจ้งเตือนไลฟ์ ${limits.free.liveAlerts} บัญชีต่อแพลตฟอร์ม`, `${limits.free.liveAlerts} live-alert accounts per platform`)}</li>
          <li><Check aria-hidden="true" />{t(`เป้าหมายเซิร์ฟเวอร์ ${limits.free.goals} เป้า`, `${limits.free.goals} server goals`)}</li>
          <li><Check aria-hidden="true" />{t(`ยศชั่วคราว ${limits.free.timedRoles} ยศ`, `${limits.free.timedRoles} timed roles`)}</li>
          <li><Check aria-hidden="true" />{t('เพลง, TTS, ทิกเก็ต, เลเวล, การ์ด และอื่น ๆ', 'Music, TTS, tickets, levels, cards and more')}</li>
        </ul>
        <Link className="btn" href="/invite">{t('เพิ่ม Prism ฟรี', 'Add Prism for free')}</Link>
      </section>

      <section className="pp-card pp-hot" aria-labelledby="pp-premium">
        <span className="pp-badge"><Sparkles aria-hidden="true" />{t(`ทดลองฟรี ${trialDays} วัน`, `${trialDays}-day free trial`)}</span>
        <p className="m">PREMIUM</p>
        <h2 id="pp-premium">Prism Premium</h2>
        <p className="pp-price" aria-live="polite"><b key={amount}>{baht(amount)}</b><span>{per}</span></p>
        <p className="pp-note">{billing === 'yearly'
          ? t(`เท่ากับ ${baht(Math.round(price.yearly / 12))} ต่อเดือน ประหยัด 2 เดือน`, `Works out to ${baht(Math.round(price.yearly / 12))} a month: two months free.`)
          : t('ต่อเซิร์ฟเวอร์ ทุกคนในเซิร์ฟได้ใช้', 'Per server. Everyone in the server benefits.')}</p>
        <ul className="pp-list">
          {features.map(feature => {
            const Icon = icons[feature.icon]
            return <li key={feature.id} className={feature.live ? undefined : 'soon'}>
              <Icon aria-hidden="true" />{th ? feature.th : feature.en}
              {!feature.live && <span className="pp-chip">{t('เร็ว ๆ นี้', 'Soon')}</span>}
            </li>
          })}
        </ul>
        <button type="button" className="btn pri pp-cta" onClick={() => setOpen(true)}><Gem aria-hidden="true" />{t(`เริ่มทดลองฟรี ${trialDays} วัน`, `Start ${trialDays}-day free trial`)}</button>
      </section>
    </div>

    <section className="pp-compare" aria-labelledby="pp-compare">
      <h2 id="pp-compare">{t('เทียบแผน', 'Compare plans')}</h2>
      <div className="pp-table" role="table">
        <div className="pp-row pp-head" role="row"><span role="columnheader">{t('ฟีเจอร์', 'Feature')}</span><span role="columnheader">{t('ฟรี', 'Free')}</span><span role="columnheader">Premium</span></div>
        {features.map(feature => <div key={feature.id} className="pp-row" role="row">
          <span role="cell">{th ? feature.th : feature.en}{!feature.live && <span className="pp-chip">{t('เร็ว ๆ นี้', 'Soon')}</span>}</span>
          <span role="cell" className="muted">{th ? feature.freeTh : feature.freeEn}</span>
          <span role="cell"><Check aria-label={t('มี', 'Included')} /></span>
        </div>)}
      </div>
    </section>

    <section className="pp-faq" aria-label="FAQ">
      {[
        [t('หมดทดลองแล้วเกิดอะไรขึ้น', 'What happens when the trial ends?'), t('เซิร์ฟเวอร์กลับเป็นแผนฟรีเอง ไม่มีการเก็บเงิน ของที่ตั้งไว้ยังอยู่ แต่เพิ่มเกินโควตาฟรีไม่ได้', 'The server goes back to Free on its own and nothing is charged. What you set up stays; you just can’t add past the free limits.')],
        [t('ทดลองได้กี่ครั้ง', 'How many trials can I get?'), t('เซิร์ฟเวอร์ละ 1 ครั้ง เปิดได้โดยคนที่มีสิทธิ์ Manage Server', 'One per server, started by someone with Manage Server.')],
        [t('จ่ายเงินยังไง', 'How do I pay?'), t('ระบบชำระเงินยังไม่เปิด ตอนนี้ใช้ได้เฉพาะทดลองฟรี เราจะแจ้งก่อนเปิดรับชำระเงิน', 'Payments aren’t open yet; for now only the free trial is available. We’ll announce before payments open.')],
      ].map(([q, a]) => <details key={q}><summary>{q}</summary><p>{a}</p></details>)}
    </section>

    {open && <Checkout locale={locale} guilds={guilds} signedIn={signedIn} billing={billing} amount={amount} per={per} trialDays={trialDays} onClose={() => setOpen(false)} />}
  </>
}

type Step = 'pick' | 'starting' | 'done'
function Checkout({ locale, guilds, signedIn, billing, amount, per, trialDays, onClose }: {
  locale: Locale; guilds: Guild[]; signedIn: boolean; billing: Billing; amount: number; per: string; trialDays: number; onClose: () => void
}) {
  const th = locale === 'th'
  const t = (thai: string, english: string) => th ? thai : english
  const dialog = useRef<HTMLDialogElement>(null)
  const titleId = useId()
  const [guildId, setGuildId] = useState(guilds[0]?.id ?? '')
  const [step, setStep] = useState<Step>('pick')
  const [error, setError] = useState('')
  const [status, setStatus] = useState<Record<string, string>>({})
  const ends = new Date(Date.now() + trialDays * 86_400_000).toLocaleDateString(th ? 'th-TH' : 'en-GB', { day: 'numeric', month: 'short', year: 'numeric' })

  useEffect(() => {
    const element = dialog.current
    element?.showModal()
    return () => element?.close()
  }, [])
  useEffect(() => {
    if (!guildId || status[guildId]) return
    const controller = new AbortController()
    fetch('/api/dashboard/premium?' + new URLSearchParams({ guildId }), { signal: controller.signal, cache: 'no-store' })
      .then(response => response.ok ? response.json() as Promise<{ status: string }> : null)
      .then(body => { if (body) setStatus(current => ({ ...current, [guildId]: body.status })) })
      .catch(() => {})
    return () => controller.abort()
  }, [guildId, status])

  const current = status[guildId]
  const blocked = current === 'trial' || current === 'active' || current === 'expired'
  async function start() {
    setStep('starting')
    setError('')
    try {
      const response = await fetch('/api/dashboard/premium', {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ guildId, changes: { action: 'trial' } }),
      })
      const body = await response.json().catch(() => null) as { error?: string } | null
      if (!response.ok) throw new Error(body?.error || t('เริ่มทดลองไม่สำเร็จ', 'Could not start the trial.'))
      setStep('done')
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : t('เริ่มทดลองไม่สำเร็จ', 'Could not start the trial.'))
      setStep('pick')
    }
  }

  return <dialog ref={dialog} className="pp-dialog" aria-labelledby={titleId} onClose={onClose} onClick={event => { if (event.target === dialog.current) onClose() }}>
    <div className="pp-sheet">
      <button type="button" className="pp-x" aria-label={t('ปิด', 'Close')} onClick={onClose}><X aria-hidden="true" /></button>
      <aside className="pp-summary">
        <p className="m">ORDER // PREMIUM</p>
        <h2 id={titleId}>Prism Premium</h2>
        <p className="muted">{billing === 'monthly' ? t('รายเดือน', 'Monthly') : t('รายปี', 'Yearly')} · {t('ต่อเซิร์ฟเวอร์', 'per server')}</p>
        <dl>
          <div><dt>{t(`ทดลองฟรี ${trialDays} วัน`, `${trialDays}-day free trial`)}</dt><dd>฿0</dd></div>
          <div><dt>{t('หลังทดลอง', 'After the trial')}</dt><dd>{baht(amount)}{per}</dd></div>
          <div className="pp-total"><dt>{t('ชำระวันนี้', 'Due today')}</dt><dd>฿0</dd></div>
        </dl>
        <p className="pp-fine">{t(`ทดลองถึง ${ends} หมดแล้วกลับเป็นแผนฟรีเอง ไม่มีการเก็บเงิน`, `Trial runs until ${ends}, then the server returns to Free. Nothing is charged.`)}</p>
      </aside>

      <div className="pp-steps">
        {step === 'done' ? <div className="pp-done" role="status">
          <span className="pp-burst" aria-hidden="true"><Check /></span>
          <h3>{t('เปิด Premium แล้ว', 'Premium is on')}</h3>
          <p className="muted">{t(`${guilds.find(guild => guild.id === guildId)?.name ?? ''} ใช้ Premium ได้ถึง ${ends}`, `${guilds.find(guild => guild.id === guildId)?.name ?? ''} has Premium until ${ends}.`)}</p>
          <Link className="btn pri" href={`/dashboard/${guildId}`}>{t('ไปที่แดชบอร์ด', 'Go to the dashboard')}</Link>
        </div> : <>
          <h3><span className="pp-n">1</span>{t('เลือกเซิร์ฟเวอร์', 'Choose a server')}</h3>
          {!signedIn ? <div className="pp-empty">
            <p className="muted">{t('เข้าสู่ระบบด้วย Discord เพื่อเลือกเซิร์ฟเวอร์ที่คุณดูแล', 'Sign in with Discord to choose a server you manage.')}</p>
            <Link className="btn pri" href={`/login?returnTo=${encodeURIComponent('/plans')}`}>{t('เข้าสู่ระบบ', 'Log in')}</Link>
          </div> : guilds.length === 0 ? <div className="pp-empty">
            <p className="muted">{t('ยังไม่มีเซิร์ฟเวอร์ที่มี Prism และคุณมีสิทธิ์ Manage Server', 'No server has Prism where you have Manage Server yet.')}</p>
            <Link className="btn pri" href="/invite">{t('เพิ่ม Prism เข้าเซิร์ฟเวอร์', 'Add Prism to a server')}</Link>
          </div> : <div className="pp-guilds" role="radiogroup" aria-label={t('เซิร์ฟเวอร์', 'Server')}>
            {guilds.map(guild => <button key={guild.id} type="button" role="radio" aria-checked={guildId === guild.id} className="pp-guild" onClick={() => { setGuildId(guild.id); setError('') }}>
              {guild.iconUrl
                // eslint-disable-next-line @next/next/no-img-element -- Discord's icon CDN
                ? <img src={guild.iconUrl} alt="" width={32} height={32} />
                : <span className="pp-gi" aria-hidden="true">{guild.name.slice(0, 1)}</span>}
              <span className="pp-gn">{guild.name}</span>
              {status[guild.id] && status[guild.id] !== 'none' && <span className="pp-chip">{status[guild.id] === 'expired' ? t('ใช้ทดลองแล้ว', 'Trial used') : 'Premium'}</span>}
            </button>)}
          </div>}

          <h3><span className="pp-n">2</span>{t('วิธีชำระเงิน', 'Payment method')}</h3>
          <div className="pp-pay" aria-disabled="true">
            <span><QrCode aria-hidden="true" />PromptPay</span>
            <span><CreditCard aria-hidden="true" />{t('บัตรเครดิต/เดบิต', 'Credit/debit card')}</span>
          </div>
          <p className="pp-fine"><Lock aria-hidden="true" />{t('ระบบชำระเงินยังไม่เปิด ทดลองฟรีไม่ต้องใส่ข้อมูลการชำระเงิน', 'Payments aren’t open yet. The free trial needs no payment details.')}</p>

          {error && <p className="pp-error" role="alert">{error}</p>}
          {blocked && <p className="pp-error" role="status">{current === 'expired' ? t('เซิร์ฟเวอร์นี้ใช้ทดลองไปแล้ว', 'This server has already used its trial.') : t('เซิร์ฟเวอร์นี้มี Premium อยู่แล้ว', 'This server already has Premium.')}</p>}
          <button type="button" className="btn pri pp-cta" disabled={!signedIn || !guildId || blocked || step === 'starting'} onClick={() => void start()}>
            {step === 'starting' ? t('กำลังเปิด…', 'Starting…') : t(`เริ่มทดลองฟรี ${trialDays} วัน · ฿0`, `Start ${trialDays}-day free trial · ฿0`)}
          </button>
        </>}
      </div>
    </div>
  </dialog>
}

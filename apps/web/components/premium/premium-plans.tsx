'use client'

import { useEffect, useId, useRef, useState } from 'react'
import { BarChart3, Check, Gem, Image as ImageIcon, Lock, Music, QrCode, Radio, Sparkles, Target, Timer, X } from 'lucide-react'
import Link from '@/components/i18n/link'
import type { Locale } from '@/lib/i18n'
import type { limits as Limits, premiumFeatures as Features, premiumPrice as Price } from '@/lib/premium/plans'

type Guild = { id: string; name: string; iconUrl: string | null }
type Billing = 'monthly' | 'yearly'
type Props = {
  locale: Locale; guilds: Guild[]; signedIn: boolean
  features: typeof Features; limits: typeof Limits; price: typeof Price; trialDays: number; payments: boolean
}

const icons = { radio: Radio, target: Target, timer: Timer, gem: Gem, music: Music, image: ImageIcon, chart: BarChart3 } as const
const baht = (value: number) => '฿' + value.toLocaleString('en')

export function PremiumPlans({ locale, guilds, signedIn, features, limits, price, trialDays, payments }: Props) {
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
        [t('จ่ายเงินยังไง', 'How do I pay?'), payments
          ? t('เลือก PromptPay ในหน้าต่างสั่งซื้อ สแกน QR ด้วยแอปธนาคาร แล้วแนบสลิป ทีมงานตรวจภายใน 24 ชั่วโมง เป็นแบบจ่ายล่วงหน้า ไม่ตัดเงินอัตโนมัติ', 'Choose PromptPay in the checkout, scan the QR with your banking app and attach the slip. It’s checked within 24 hours. It’s prepaid and never charged automatically.')
          : t('ระบบชำระเงินยังไม่เปิด ตอนนี้ใช้ได้เฉพาะทดลองฟรี เราจะแจ้งก่อนเปิดรับชำระเงิน', 'Payments aren’t open yet; for now only the free trial is available. We’ll announce before payments open.')],
      ].map(([q, a]) => <details key={q}><summary>{q}</summary><p>{a}</p></details>)}
    </section>

    {open && <Checkout locale={locale} guilds={guilds} signedIn={signedIn} billing={billing} amount={amount} per={per} trialDays={trialDays} payments={payments} onClose={() => setOpen(false)} />}
  </>
}

type Step = 'pick' | 'starting' | 'done'
type Order = { id: string; amountSatang: number; status: 'awaiting_slip' | 'review'; createdAt: string; plan: Billing; qr: { svg: string } | null }
type GuildState = { status: string; order: Order | null }
type Mode = 'trial' | 'pay'

function Checkout({ locale, guilds, signedIn, billing, amount, per, trialDays, payments, onClose }: {
  locale: Locale; guilds: Guild[]; signedIn: boolean; billing: Billing; amount: number; per: string; trialDays: number; payments: boolean; onClose: () => void
}) {
  const th = locale === 'th'
  const t = (thai: string, english: string) => th ? thai : english
  const dialog = useRef<HTMLDialogElement>(null)
  const titleId = useId()
  const [guildId, setGuildId] = useState(guilds[0]?.id ?? '')
  const [step, setStep] = useState<Step>('pick')
  const [error, setError] = useState('')
  const [state, setState] = useState<Record<string, GuildState>>({})
  const [chosen, setChosen] = useState<Mode | null>(null)
  const ends = new Date(Date.now() + trialDays * 86_400_000).toLocaleDateString(th ? 'th-TH' : 'en-GB', { day: 'numeric', month: 'short', year: 'numeric' })

  useEffect(() => {
    const element = dialog.current
    element?.showModal()
    return () => element?.close()
  }, [])
  useEffect(() => {
    if (!guildId || state[guildId]) return
    const controller = new AbortController()
    fetch('/api/dashboard/premium?' + new URLSearchParams({ guildId }), { signal: controller.signal, cache: 'no-store' })
      .then(response => response.ok ? response.json() as Promise<GuildState> : null)
      .then(body => { if (body) setState(current => ({ ...current, [guildId]: { status: body.status, order: body.order ?? null } })) })
      .catch(() => {})
    return () => controller.abort()
  }, [guildId, state])

  const current = state[guildId]
  const trialUsed = !!current && current.status !== 'none'
  const mode: Mode = chosen ?? (trialUsed || current?.order ? 'pay' : 'trial')
  const order = current?.order ?? null
  const setOrder = (next: Order | null) => setState(value => ({ ...value, [guildId]: { status: value[guildId]?.status ?? 'none', order: next } }))
  const fallback = t('ทำรายการไม่สำเร็จ ลองอีกครั้ง', 'That didn’t work. Try again.')

  async function post(changes: Record<string, unknown>) {
    const response = await fetch('/api/dashboard/premium', {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ guildId, changes }),
    })
    const body = await response.json().catch(() => null) as { error?: string; order?: Order } | null
    if (!response.ok) throw new Error(body?.error || fallback)
    return body
  }
  async function run(work: () => Promise<void>) {
    setStep('starting')
    setError('')
    try {
      await work()
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : fallback)
      setStep('pick')
    }
  }
  const startTrial = () => run(async () => { await post({ action: 'trial' }); setStep('done') })
  const createOrder = () => run(async () => { setOrder((await post({ action: 'order', plan: billing }))?.order ?? null); setStep('pick') })
  async function uploadSlip(file: File | undefined) {
    if (!file || !order) return
    if (file.size > 2_000_000) return setError(t('รูปสลิปต้องไม่เกิน 2 MB', 'The slip image must be 2 MB or smaller.'))
    const image = await new Promise<string>((resolve, reject) => {
      const reader = new FileReader()
      reader.onload = () => resolve(String(reader.result))
      reader.onerror = () => reject(new Error(fallback))
      reader.readAsDataURL(file)
    })
    await run(async () => { setOrder((await post({ action: 'slip', orderId: order.id, image }))?.order ?? null); setStep('pick') })
  }

  const due = mode === 'pay' ? (order ? order.amountSatang / 100 : amount) : 0
  return <dialog ref={dialog} className="pp-dialog" aria-labelledby={titleId} onClose={onClose} onClick={event => { if (event.target === dialog.current) onClose() }}>
    <div className="pp-sheet">
      <button type="button" className="pp-x" aria-label={t('ปิด', 'Close')} onClick={onClose}><X aria-hidden="true" /></button>
      <aside className="pp-summary">
        <p className="m">ORDER // PREMIUM</p>
        <h2 id={titleId}>Prism Premium</h2>
        <p className="muted">{billing === 'monthly' ? t('รายเดือน', 'Monthly') : t('รายปี', 'Yearly')} · {t('ต่อเซิร์ฟเวอร์', 'per server')}</p>
        <dl>
          {mode === 'trial' ? <>
            <div><dt>{t(`ทดลองฟรี ${trialDays} วัน`, `${trialDays}-day free trial`)}</dt><dd>฿0</dd></div>
            <div><dt>{t('หลังทดลอง', 'After the trial')}</dt><dd>{baht(amount)}{per}</dd></div>
          </> : <>
            <div><dt>{billing === 'monthly' ? t('Premium 30 วัน', 'Premium, 30 days') : t('Premium 365 วัน', 'Premium, 365 days')}</dt><dd>{baht(amount)}</dd></div>
            {order && <div><dt>{t('เศษสตางค์สำหรับตรวจยอด', 'Satang to match your payment')}</dt><dd>+฿{((order.amountSatang % 100) / 100).toFixed(2)}</dd></div>}
          </>}
          <div className="pp-total"><dt>{t('ชำระวันนี้', 'Due today')}</dt><dd>฿{due.toFixed(due % 1 ? 2 : 0)}</dd></div>
        </dl>
        <p className="pp-fine">{mode === 'trial'
          ? t(`ทดลองถึง ${ends} หมดแล้วกลับเป็นแผนฟรีเอง ไม่มีการเก็บเงิน`, `Trial runs until ${ends}, then the server returns to Free. Nothing is charged.`)
          : t('จ่ายล่วงหน้า ไม่ตัดเงินอัตโนมัติ ต่ออายุจากวันหมดเดิมถ้ายังใช้อยู่', 'Prepaid, never charged automatically. Extends from the current end date if Premium is still on.')}</p>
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
            {guilds.map(guild => <button key={guild.id} type="button" role="radio" aria-checked={guildId === guild.id} className="pp-guild" onClick={() => { setGuildId(guild.id); setChosen(null); setError('') }}>
              {guild.iconUrl
                // eslint-disable-next-line @next/next/no-img-element -- Discord's icon CDN
                ? <img src={guild.iconUrl} alt="" width={32} height={32} />
                : <span className="pp-gi" aria-hidden="true">{guild.name.slice(0, 1)}</span>}
              <span className="pp-gn">{guild.name}</span>
              {state[guild.id] && state[guild.id]!.status !== 'none' && <span className="pp-chip">{state[guild.id]!.status === 'expired' ? t('หมดอายุ', 'Expired') : state[guild.id]!.status === 'trial' ? t('ทดลองอยู่', 'On trial') : 'Premium'}</span>}
            </button>)}
          </div>}

          <h3><span className="pp-n">2</span>{t('วิธีรับ Premium', 'How to get Premium')}</h3>
          <div className="pp-modes" role="radiogroup" aria-label={t('วิธีรับ Premium', 'How to get Premium')}>
            <button type="button" role="radio" aria-checked={mode === 'trial'} disabled={trialUsed} onClick={() => setChosen('trial')}><Sparkles aria-hidden="true" />{t(`ทดลองฟรี ${trialDays} วัน`, `${trialDays}-day free trial`)}</button>
            <button type="button" role="radio" aria-checked={mode === 'pay'} disabled={!payments} onClick={() => setChosen('pay')}><QrCode aria-hidden="true" />PromptPay</button>
          </div>
          {!payments && <p className="pp-fine"><Lock aria-hidden="true" />{t('ยังไม่เปิดรับชำระด้วย PromptPay ตอนนี้ใช้ได้เฉพาะทดลองฟรี', 'PromptPay payments aren’t open yet. Only the free trial is available.')}</p>}

          {mode === 'pay' && payments && signedIn && guildId && (order?.status === 'review' ? <p className="pp-fine" role="status"><Check aria-hidden="true" />{t('ได้รับสลิปแล้ว รอตรวจภายใน 24 ชั่วโมง เมื่ออนุมัติ Premium จะเปิดให้เซิร์ฟเวอร์นี้เอง', 'Slip received. It’s checked within 24 hours, and Premium turns on for this server once approved.')}</p>
            : order?.qr ? <div className="pp-qr">
              <div className="pp-qr-img" role="img" aria-label={t('QR PromptPay', 'PromptPay QR code')} dangerouslySetInnerHTML={{ __html: order.qr.svg }} />
              <div>
                <b>฿{(order.amountSatang / 100).toFixed(2)}</b>
                <p>{t('สแกนด้วยแอปธนาคาร โอนให้ตรงยอดนี้รวมเศษสตางค์ แล้วแนบสลิป QR ใช้ได้ 24 ชั่วโมง', 'Scan with your banking app, pay exactly this amount including satang, then attach the slip. The QR is valid for 24 hours.')}</p>
                <label className="btn sm pp-upload" style={{ marginTop: 12 }}>
                  <input type="file" accept="image/png,image/jpeg,image/webp" onChange={event => void uploadSlip(event.target.files?.[0])} disabled={step === 'starting'} />
                  {step === 'starting' ? t('กำลังส่ง…', 'Sending…') : t('แนบสลิป', 'Attach slip')}
                </label>
              </div>
            </div> : null)}

          {error && <p className="pp-error" role="alert">{error}</p>}
          {mode === 'trial' && current && current.status !== 'none' && <p className="pp-error" role="status">{t('เซิร์ฟเวอร์นี้ใช้ทดลองไปแล้ว', 'This server has already used its trial.')}</p>}
          {mode === 'trial'
            ? <button type="button" className="btn pri pp-cta" disabled={!signedIn || !guildId || trialUsed || step === 'starting'} onClick={() => void startTrial()}>
              {step === 'starting' ? t('กำลังเปิด…', 'Starting…') : t(`เริ่มทดลองฟรี ${trialDays} วัน · ฿0`, `Start ${trialDays}-day free trial · ฿0`)}
            </button>
            : !order && <button type="button" className="btn pri pp-cta" disabled={!signedIn || !guildId || !payments || step === 'starting'} onClick={() => void createOrder()}>
              {step === 'starting' ? t('กำลังสร้าง QR…', 'Making the QR…') : t(`สร้าง QR PromptPay · ${baht(amount)}`, `Make a PromptPay QR · ${baht(amount)}`)}
            </button>}
        </>}
      </div>
    </div>
  </dialog>
}

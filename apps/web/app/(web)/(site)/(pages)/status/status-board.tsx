'use client'

import { Check, CircleAlert, Database, Globe, KeyRound, Minus, Radio, RefreshCw, TriangleAlert, Webhook } from 'lucide-react'
import { useCallback, useEffect, useRef, useState } from 'react'
import { useLocale } from '@/components/i18n/locale-provider'
import { localize, type Locale, type Localized } from '@/lib/i18n'
import { serviceIds, type HistoryDay, type HistoryState, type Probe, type ServiceId, type StatusReport } from '@/lib/status/types'

import { ShardBoard } from './shard-board'

const historySize = 30
const services = {
  web: { label: { th: 'เว็บ Prism', en: 'Prism website' }, description: { th: 'ตรวจการตอบสนองของหน้าแรก', en: 'Checks whether the home page responds.' }, Icon: Globe },
  interactions: { label: { th: 'Discord HTTP Interactions', en: 'Discord HTTP Interactions' }, description: { th: 'ตรวจว่าปลายทางปฏิเสธคำขอที่ไม่มีลายเซ็นด้วย HTTP 401', en: 'Checks that the endpoint rejects unsigned requests with HTTP 401.' }, Icon: Webhook },
  'supabase-db': { label: { th: 'Supabase DB', en: 'Supabase DB' }, description: { th: 'เปิดการเชื่อมต่อ PostgreSQL และรันคำสั่ง SELECT 1', en: 'Opens a PostgreSQL connection and runs SELECT 1.' }, Icon: Database },
  'supabase-auth': { label: { th: 'Supabase Auth', en: 'Supabase Auth' }, description: { th: 'ตรวจการตอบสนองของ Auth Health API', en: 'Checks the Auth Health API.' }, Icon: KeyRound },
  lavalink: { label: { th: 'Lavalink (เซิร์ฟเวอร์เพลง)', en: 'Lavalink (music server)' }, description: { th: 'ตรวจ REST API ของโหนดเสียง หรือใช้รายงานล่าสุดจาก Music Worker เมื่อเว็บเข้าถึงโหนดโดยตรงไม่ได้', en: 'Checks the voice node’s REST API, or the Music Worker’s latest report when the website cannot reach the node.' }, Icon: Radio },
} satisfies Record<ServiceId, { label: Localized; description: Localized; Icon: typeof Globe }>

const states = {
  up: { label: { th: 'ทำงานปกติ', en: 'Operational' }, Icon: Check, text: 'text-emerald-200', bar: 'bg-emerald-400/80', badge: 'bg-emerald-500/10' },
  degraded: { label: { th: 'ประสิทธิภาพลดลง', en: 'Degraded' }, Icon: TriangleAlert, text: 'text-amber-200', bar: 'bg-amber-400/80', badge: 'bg-amber-500/10' },
  down: { label: { th: 'ตรวจไม่ผ่าน', en: 'Check failed' }, Icon: CircleAlert, text: 'text-rose-200', bar: 'bg-rose-400/80', badge: 'bg-rose-500/10' },
  unconfigured: { label: { th: 'ยังไม่ตั้งค่า', en: 'Unconfigured' }, Icon: Minus, text: 'text-zinc-300', bar: 'bg-white/10', badge: 'bg-white/5' },
  unknown: { label: { th: 'ไม่มีข้อมูล', en: 'No data' }, Icon: Minus, text: 'text-zinc-300', bar: 'bg-white/10', badge: 'bg-white/5' },
} as const

const reasons: Record<NonNullable<Probe['reason']>, Localized> = {
  timeout: { th: 'บริการตอบกลับเกินเวลาที่กำหนด', en: 'The service did not respond before the timeout.' },
  request: { th: 'เชื่อมต่อบริการไม่ได้', en: 'The service could not be reached.' },
  response: { th: 'บริการส่งผลตอบกลับต่างจากที่คาดไว้', en: 'The service returned an unexpected response.' },
  'discord-config': { th: 'ปลายทางตอบ HTTP 401 แล้ว ยังต้องตั้งค่าแอป Discord', en: 'The endpoint returned HTTP 401. The Discord app still needs setup.' },
  slow: { th: 'บริการใช้เวลาตอบสนองตั้งแต่ 1,200 ms', en: 'The response took at least 1,200 ms.' },
  'worker-connecting': { th: 'Music Worker ออนไลน์ แต่ยังเชื่อมต่อ Lavalink ไม่ได้', en: 'The Music Worker is online but cannot connect to Lavalink yet.' },
  'worker-offline': { th: 'Music Worker ไม่ส่งรายงานเกิน 90 วินาที อาจออฟไลน์อยู่', en: 'The Music Worker has not reported for over 90 seconds and may be offline.' },
  'worker-queue': { th: 'Music Worker ออนไลน์ แต่อ่านคำขอเพลงจากฐานข้อมูลไม่ได้ คำสั่งเพลงจึงยังไม่ทำงาน', en: 'The Music Worker is online but cannot read music requests from the database, so music commands get no answer.' },
}

function formatters(language: string) {
  return {
    sampleTime: new Intl.DateTimeFormat(language, {
      day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', second: '2-digit', timeZone: 'Asia/Bangkok',
    }),
    dayTime: new Intl.DateTimeFormat(language, { day: 'numeric', month: 'short', timeZone: 'Asia/Bangkok' }),
    percent: new Intl.NumberFormat(language, { maximumFractionDigits: 1, style: 'percent' }),
  }
}
const format = { th: formatters('th-TH'), en: formatters('en') }
const liveStates = ['up', 'degraded', 'down', 'unconfigured'] as const
const dailyStates = ['up', 'degraded', 'down', 'unknown'] as const

export function StatusBoard() {
  const locale = useLocale()
  const t = (th: string, en: string) => localize(locale, th, en)
  const { sampleTime } = format[locale]
  const [report, setReport] = useState<StatusReport | null>(null)
  const [loading, setLoading] = useState(true)
  const [failed, setFailed] = useState(false)
  const request = useRef<AbortController | null>(null)

  const refresh = useCallback(async () => {
    if (request.current) return
    const controller = new AbortController()
    request.current = controller
    setLoading(true)
    setFailed(false)

    try {
      const response = await fetch('/api/status', { cache: 'no-store', signal: AbortSignal.any([controller.signal, AbortSignal.timeout(8_000)]) })
      if (!response.ok) throw new Error('Status response not available')
      setReport(await response.json() as StatusReport)
    } catch {
      if (!controller.signal.aborted) setFailed(true)
    } finally {
      if (request.current === controller) {
        request.current = null
        setLoading(false)
      }
    }
  }, [])

  useEffect(() => {
    void refresh()
    const timer = window.setInterval(() => {
      if (document.visibilityState === 'visible') void refresh()
    }, 30_000)
    return () => {
      clearInterval(timer)
      request.current?.abort()
      request.current = null
    }
  }, [refresh])

  const sample = report?.sample
  const history = report?.history
  const counts = sample ? serviceIds.map((id) => sample.services[id].state) : []

  const stateColor = { up: 'var(--ok)', degraded: 'var(--am)', down: 'var(--bad)', unconfigured: 'var(--dim)' } as const
  return (
    <>
      <section className="panel sum" aria-labelledby="status-summary" aria-busy={loading}>
        <div>
          <h3 id="status-summary">{t('ผลตรวจล่าสุด', 'Latest check')}</h3>
          <span className="m" role="status">
            {failed ? (sample ? t('อัปเดตไม่สำเร็จ · แสดงผลล่าสุด', 'COULD NOT REFRESH · SHOWING LAST CHECK') : t('โหลดผลตรวจไม่สำเร็จ', 'COULD NOT LOAD STATUS'))
              : loading && !sample ? t('กำลังตรวจบริการ…', 'CHECKING SERVICES…')
              : sample ? <>{t('ตรวจล่าสุด ', 'LAST CHECK ')}<time dateTime={sample.checkedAt}>{sampleTime.format(new Date(sample.checkedAt)).toUpperCase()}</time>{t(' (เวลาไทย)', ' BANGKOK')}</> : null}
          </span>
          {sample && <div className="row">{liveStates.map(state => <span key={state} style={{ color: stateColor[state] }}>{states[state].label[locale]} {counts.filter(value => value === state).length}</span>)}</div>}
        </div>
        <button className="btn" type="button" disabled={loading} onClick={() => void refresh()}>
          <RefreshCw size={16} className={loading ? 'motion-safe:animate-spin' : undefined} aria-hidden />{loading ? t('กำลังตรวจ', 'Checking…') : t('ตรวจอีกครั้ง', 'Check again')}
        </button>
      </section>

      <ShardBoard report={report?.shards} failed={failed} />

      <section className="panel" style={{ marginTop: 14 }} aria-labelledby="service-status">
        <div className="sum">
          <div>
            <h3 id="service-status">{t('สถานะรายบริการ', 'Service status')}</h3>
            <p className="note" style={{ fontSize: 14, color: 'var(--dim)', margin: 0 }}>
              {history?.mode === 'demo' ? t('แถบแสดงประวัติ 30 วันแบบตัวอย่าง ผลตรวจล่าสุดเป็นข้อมูลจริง', 'Bars show a sample 30-day history. The latest check shows live results.')
                : history?.mode === 'unavailable' ? t('แหล่งประวัติ 30 วันยังไม่ตอบสนอง', 'The 30-day history is unavailable.')
                : history?.mode === 'unconfigured' ? t('ยังไม่ได้ตั้งแหล่งประวัติ 30 วัน แถบประวัติจึงว่าง ส่วนผลตรวจล่าสุดทางขวาเป็นข้อมูลจริง', 'No 30-day history source is set up, so the bars are empty. The latest check on the right is live.')
                : t('ประวัติการตรวจ 30 วันตามเวลาไทย', '30-day history in Bangkok time.')}
            </p>
          </div>
          <div className="legend" role="group" aria-label={t('ความหมายของแถบประวัติ', 'History color legend')}>
            {dailyStates.map(state => <Legend key={state} state={state} locale={locale} />)}
          </div>
        </div>
        {serviceIds.map(id => <ServiceRow key={id} id={id} locale={locale} probe={sample?.services[id]} days={history?.days} demo={history?.mode === 'demo'} />)}
      </section>
      <p className="note" style={{ marginTop: 16 }}>
        {t('ระบบตรวจอัตโนมัติทุก 30 วินาทีขณะเปิดหน้านี้ ระยะเวลาแฝงวัดจากเซิร์ฟเวอร์ Prism การทดสอบคำสั่ง Discord ที่ลงลายเซ็นและการเล่นเสียงใน Discord ใช้การตรวจแยกต่างหาก',
          'Services are checked every 30 seconds while this page is visible. Latency is measured from the Prism server. Signed Discord commands and Discord voice playback require separate checks.')}
      </p>
    </>
  )
}

const tickColor: Record<HistoryState, string> = { up: 'var(--ok)', degraded: 'var(--am)', down: 'var(--bad)', unknown: '#ffffff22' }

function Legend({ state, locale }: { state: HistoryState; locale: Locale }) {
  return <span><i style={{ background: tickColor[state] }} aria-hidden />{states[state].label[locale]}</span>
}

function ServiceRow({ id, probe, days, demo, locale }: { id: ServiceId; probe?: Probe; days?: HistoryDay[]; demo: boolean; locale: Locale }) {
  const t = (th: string, en: string) => localize(locale, th, en)
  const { dayTime, percent } = format[locale]
  const { label, description } = services[id]
  const known = days?.filter(day => day.services[id] !== 'unknown') ?? []
  const operational = known.filter(day => day.services[id] === 'up').length
  const chip = !probe ? 'mu' : probe.state === 'up' ? 'ok' : probe.state === 'down' ? 'bad' : probe.state === 'degraded' ? '' : 'mu'
  const summary = known.length ? t(`ปกติ ${percent.format(operational / known.length)} (${operational}/${known.length} วัน)`, `Operational ${percent.format(operational / known.length)} (${operational}/${known.length} days)`) : t('ไม่มีวันรายงาน', 'No reported days')
  return (
    <div className="svc">
      <div>
        <h4>{label[locale]}</h4>
        <p>{description[locale]}</p>
        {probe?.reason && <p style={{ color: 'var(--am)' }}>{reasons[probe.reason][locale]}</p>}
        {probe?.source === 'worker' && <p>{t('ที่มา: รายงานล่าสุดจาก Music Worker', 'Source: the Music Worker’s latest report')}
          {probe.sources && <>{' · '}{(['youtube', 'soundcloud'] as const).map(site => `${site === 'youtube' ? 'YouTube' : 'SoundCloud'} ${
            probe.sources![site] === 'ok' ? t('ค้นหาได้', 'searches') : probe.sources![site] === 'failing' ? t('ค้นหาไม่ผ่าน', 'search failing') : t('ยังไม่ทราบ', 'unknown')}`).join(' · ')}</>}</p>}
      </div>
      <div className="ticks" role="img" aria-label={`${demo ? t('30 วัน · ตัวอย่าง', '30 days · sample') : t('ย้อนหลัง 30 วัน', 'Last 30 days')} · ${summary}`}>
        {Array.from({ length: historySize }, (_, index) => {
          const day = days?.[index]
          const state = day?.services[id] ?? 'unknown'
          return <i key={index} className={state === 'unknown' ? 'n' : state === 'up' ? undefined : 'd'} style={state === 'down' ? { background: 'var(--bad)' } : undefined}
            title={day ? `${dayTime.format(new Date(day.date))} · ${states[state].label[locale]}` : states[state].label[locale]} />
        })}
      </div>
      <div className="lat">
        <span className={`chip ${chip}`}><i />{probe ? states[probe.state].label[locale] : t('รอผลตรวจ', 'Awaiting check')}</span>
        <div style={{ marginTop: 6, color: 'var(--dim)' }}>{probe?.latencyMs != null ? `${probe.latencyMs} ms` : t('ไม่มีค่าเวลาแฝง', 'No latency data')}</div>
      </div>
    </div>
  )
}

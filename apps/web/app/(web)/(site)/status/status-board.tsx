'use client'

import { Activity, Check, CircleAlert, Clock3, Database, Globe, KeyRound, Minus, Radio, RefreshCw, TriangleAlert, Webhook } from 'lucide-react'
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
  lavalink: { label: { th: 'Lavalink', en: 'Lavalink' }, description: { th: 'ตรวจการตอบสนองของ REST API สำหรับโหนดเสียง', en: 'Checks the voice node’s REST API.' }, Icon: Radio },
} satisfies Record<ServiceId, { label: Localized; description: Localized; Icon: typeof Globe }>

const states = {
  up: { label: { th: 'ทำงานปกติ', en: 'Operational' }, Icon: Check, text: 'text-emerald-200', bar: 'bg-emerald-400/80', badge: 'border-emerald-500/30 bg-emerald-500/10' },
  degraded: { label: { th: 'ประสิทธิภาพลดลง', en: 'Degraded' }, Icon: TriangleAlert, text: 'text-amber-200', bar: 'bg-amber-400/80', badge: 'border-amber-500/30 bg-amber-500/10' },
  down: { label: { th: 'ตรวจไม่ผ่าน', en: 'Check failed' }, Icon: CircleAlert, text: 'text-rose-200', bar: 'bg-rose-400/80', badge: 'border-rose-500/30 bg-rose-500/10' },
  unconfigured: { label: { th: 'ยังไม่ตั้งค่า', en: 'Unconfigured' }, Icon: Minus, text: 'text-zinc-300', bar: 'bg-white/10', badge: 'border-white/15 bg-white/5' },
  unknown: { label: { th: 'ไม่มีข้อมูล', en: 'No data' }, Icon: Minus, text: 'text-zinc-300', bar: 'bg-white/10', badge: 'border-white/15 bg-white/5' },
} as const

const reasons: Record<NonNullable<Probe['reason']>, Localized> = {
  timeout: { th: 'บริการตอบกลับเกินเวลาที่กำหนด', en: 'The service did not respond before the timeout.' },
  request: { th: 'เชื่อมต่อบริการไม่ได้', en: 'The service could not be reached.' },
  response: { th: 'บริการส่งผลตอบกลับต่างจากที่คาดไว้', en: 'The service returned an unexpected response.' },
  'discord-config': { th: 'ปลายทางตอบ HTTP 401 แล้ว ยังต้องตั้งค่าแอป Discord', en: 'The endpoint returned HTTP 401. The Discord app still needs setup.' },
  slow: { th: 'บริการใช้เวลาตอบสนองตั้งแต่ 1,200 ms', en: 'The response took at least 1,200 ms.' },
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

  return (
    <>
      <section className="panel mt-7 flex flex-wrap items-center justify-between gap-5 border-indigo-400/25 bg-indigo-400/[0.055]" aria-labelledby="status-summary" aria-busy={loading}>
        <div className="flex min-w-0 items-start gap-3">
          <span className="grid size-11 shrink-0 place-items-center rounded-xl border border-indigo-400/25 bg-indigo-400/10 text-indigo-200"><Activity size={22} aria-hidden /></span>
          <div>
            <h2 id="status-summary" className="text-lg font-semibold">{t('ผลตรวจล่าสุด', 'Latest check')}</h2>
            <div role="status" className="muted mt-1 text-sm">
              {failed && <p className="text-rose-200">{sample
                ? t('อัปเดตผลตรวจไม่สำเร็จ กำลังแสดงผลล่าสุดที่ได้รับ', 'Could not refresh. Showing the last successful check.')
                : t('โหลดผลตรวจไม่สำเร็จ ลองตรวจอีกครั้ง', 'Could not load status. Try checking again.')}</p>}
              {loading && (sample ? t('กำลังอัปเดตผลตรวจ', 'Refreshing service status…') : t('กำลังตรวจบริการ', 'Checking services…'))}
              {sample && <p><time dateTime={sample.checkedAt}>{sampleTime.format(new Date(sample.checkedAt))}</time>{' '}{t('(เวลาไทย)', '(Bangkok time)')}</p>}
            </div>
            {sample && (
              <ul className="mt-2 flex flex-wrap gap-x-3 gap-y-1 text-xs">
                {liveStates.map((state) => <li key={state} className={states[state].text}>{states[state].label[locale]} {counts.filter((value) => value === state).length}</li>)}
              </ul>
            )}
          </div>
        </div>
        <button className="button shrink-0" type="button" disabled={loading} onClick={() => void refresh()}>
          <RefreshCw size={16} className={loading ? 'motion-safe:animate-spin' : undefined} aria-hidden /> {loading ? t('กำลังตรวจ', 'Checking…') : t('ตรวจอีกครั้ง', 'Check again')}
        </button>
      </section>

      <ShardBoard report={report?.shards} failed={failed} />

      <section className="mt-9" aria-labelledby="service-status">
        <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
          <div>
            <h2 id="service-status" className="text-2xl font-semibold">{t('สถานะรายบริการ', 'Service status')}</h2>
            <p className="muted mt-2 text-sm">
              {history?.mode === 'demo' && <strong className="mr-1.5 text-amber-200">{t('ประวัติ 30 วันเป็นตัวอย่าง', 'Sample 30-day history.')}</strong>}
              {history?.mode === 'demo'
                ? t('ผลตรวจล่าสุดเป็นข้อมูลที่วัดจริง', 'The latest check shows live results.')
                : history?.mode === 'unavailable'
                  ? t('แหล่งประวัติ 30 วันยังไม่ตอบสนอง', 'The 30-day history is unavailable.')
                  : t('ประวัติการตรวจ 30 วันตามเวลาไทย', '30-day history in Bangkok time.')}
            </p>
          </div>
          <div className="muted flex flex-wrap gap-x-3 gap-y-1 text-xs" role="group" aria-label={t('ความหมายของแถบประวัติ', 'History color legend')}>
            {dailyStates.map((state) => <Legend key={state} state={state} locale={locale} />)}
          </div>
        </div>
        <div className="grid gap-3">
          {serviceIds.map((id) => <ServiceRow key={id} id={id} locale={locale} probe={sample?.services[id]} days={history?.days} demo={history?.mode === 'demo'} />)}
        </div>
        <p className="muted mt-4 max-w-4xl text-xs leading-relaxed">
          {t(
            'ระบบตรวจอัตโนมัติทุก 30 วินาทีขณะเปิดหน้านี้ ระยะเวลาแฝงวัดจากเซิร์ฟเวอร์ Prism การทดสอบคำสั่ง Discord ที่ลงลายเซ็นและการเล่นเสียงใน Discord ใช้การตรวจแยกต่างหาก',
            'Services are checked every 30 seconds while this page is visible. Latency is measured from the Prism server. Signed Discord commands and Discord voice playback require separate checks.',
          )}
        </p>
      </section>
    </>
  )
}

function Legend({ state, locale }: { state: HistoryState; locale: Locale }) {
  return <span className="inline-flex items-center gap-1.5"><span className={`size-2 rounded-sm ${states[state].bar}`} aria-hidden />{states[state].label[locale]}</span>
}

function ServiceRow({ id, probe, days, demo, locale }: { id: ServiceId; probe?: Probe; days?: HistoryDay[]; demo: boolean; locale: Locale }) {
  const t = (th: string, en: string) => localize(locale, th, en)
  const { dayTime, percent } = format[locale]
  const dateLabel = (date: string) => dayTime.format(new Date(date))
  const { label, description, Icon } = services[id]
  const status = probe ? states[probe.state] : null
  const Marker = status?.Icon ?? Clock3
  const known = days?.filter((day) => day.services[id] !== 'unknown') ?? []
  const operational = known.filter((day) => day.services[id] === 'up').length

  return (
    <article className="panel grid min-w-0 gap-4 md:grid-cols-[1fr_minmax(250px,1fr)] md:items-center">
      <div className="flex min-w-0 items-start gap-3">
        <span className="grid size-10 shrink-0 place-items-center rounded-lg border border-white/10 bg-white/5 text-indigo-200"><Icon size={19} aria-hidden /></span>
        <div className="min-w-0">
          <h3 className="font-semibold">{label[locale]}</h3>
          <p className="muted mt-1 text-xs">{description[locale]}</p>
          <div className="mt-2 flex flex-wrap items-center gap-2.5 text-xs">
            <span className={`inline-flex items-center gap-1.5 rounded-full border px-2 py-0.5 ${status?.text ?? 'text-zinc-300'} ${status?.badge ?? 'border-white/15 bg-white/5'}`}><Marker size={13} aria-hidden />{status?.label[locale] ?? t('รอผลตรวจ', 'Awaiting check')}</span>
            <span className="muted font-mono">{probe?.latencyMs != null ? `${probe.latencyMs} ms` : t('ไม่มีค่าเวลาแฝง', 'No latency data')}</span>
          </div>
          {probe?.reason && <p className="muted mt-2 text-xs">{reasons[probe.reason][locale]}</p>}
        </div>
      </div>
      <div className="min-w-0">
        <div className="mb-2 flex flex-wrap items-center justify-between gap-2 text-xs">
          <span className="muted">{demo ? t('30 วัน · ตัวอย่าง', '30 days · sample') : t('ย้อนหลัง 30 วัน', 'Last 30 days')}</span>
          <span className="font-mono text-indigo-100">{known.length
            ? t(
                `ปกติ ${percent.format(operational / known.length)} (${operational}/${known.length} วัน)`,
                `Operational ${percent.format(operational / known.length)} (${operational}/${known.length} days)`,
              )
            : t('ไม่มีวันรายงาน', 'No reported days')}</span>
        </div>
        <div className="grid grid-cols-[repeat(30,minmax(0,1fr))] gap-0.5 sm:gap-1" aria-hidden>
          {Array.from({ length: historySize }, (_, index) => {
            const day = days?.[index]
            const state = day?.services[id] ?? 'unknown'
            return <span key={index} className={`h-5 rounded-xs sm:h-6 ${states[state].bar}`} title={day ? `${dateLabel(day.date)} · ${states[state].label[locale]}` : states[state].label[locale]} />
          })}
        </div>
        {days && <details className="mt-2 text-xs">
          <summary className="w-fit text-indigo-200">{t('ดูข้อมูลรายวัน', 'View daily history')}</summary>
          <ul className="mt-2 grid max-h-40 gap-1 overflow-y-auto sm:grid-cols-2">
            {days.map((day) => <li key={day.date} className="muted"><time dateTime={day.date}>{dateLabel(day.date)}</time><span aria-hidden> · </span><span>{states[day.services[id]].label[locale]}</span></li>)}
          </ul>
        </details>}
      </div>
    </article>
  )
}

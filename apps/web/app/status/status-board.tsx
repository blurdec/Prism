'use client'

import { Activity, Check, CircleAlert, Clock3, Database, Globe, KeyRound, Minus, Radio, RefreshCw, TriangleAlert, Webhook } from 'lucide-react'
import { useCallback, useEffect, useRef, useState } from 'react'
import { serviceIds, type HistoryDay, type HistoryState, type Probe, type ServiceId, type StatusReport } from '@/lib/status/types'

const historySize = 30
const services = {
  web: { label: 'เว็บ Prism', description: 'ตรวจการตอบสนองของหน้าแรก', Icon: Globe },
  interactions: { label: 'Discord HTTP Interactions', description: 'ตรวจว่าปลายทางปฏิเสธคำขอที่ไม่มีลายเซ็นด้วย HTTP 401', Icon: Webhook },
  'supabase-db': { label: 'Supabase DB', description: 'เปิดการเชื่อมต่อ PostgreSQL และรันคำสั่ง SELECT 1', Icon: Database },
  'supabase-auth': { label: 'Supabase Auth', description: 'ตรวจการตอบสนองของ Auth Health API', Icon: KeyRound },
  lavalink: { label: 'Lavalink', description: 'ตรวจการตอบสนองของ REST API สำหรับโหนดเสียง', Icon: Radio },
} satisfies Record<ServiceId, { label: string; description: string; Icon: typeof Globe }>

const states = {
  up: { label: 'ทำงานปกติ', Icon: Check, text: 'text-emerald-200', bar: 'bg-emerald-400/80', badge: 'border-emerald-500/30 bg-emerald-500/10' },
  degraded: { label: 'ประสิทธิภาพลดลง', Icon: TriangleAlert, text: 'text-amber-200', bar: 'bg-amber-400/80', badge: 'border-amber-500/30 bg-amber-500/10' },
  down: { label: 'ตรวจไม่ผ่าน', Icon: CircleAlert, text: 'text-rose-200', bar: 'bg-rose-400/80', badge: 'border-rose-500/30 bg-rose-500/10' },
  unconfigured: { label: 'ยังไม่ตั้งค่า', Icon: Minus, text: 'text-zinc-300', bar: 'bg-white/10', badge: 'border-white/15 bg-white/5' },
  unknown: { label: 'ไม่มีข้อมูล', Icon: Minus, text: 'text-zinc-300', bar: 'bg-white/10', badge: 'border-white/15 bg-white/5' },
} as const

const reasons: Record<NonNullable<Probe['reason']>, string> = {
  timeout: 'บริการตอบกลับเกินเวลาที่กำหนด',
  request: 'เชื่อมต่อบริการไม่ได้',
  response: 'บริการส่งผลตอบกลับต่างจากที่คาดไว้',
  'discord-config': 'ปลายทางตอบ HTTP 401 แล้ว ยังต้องตั้งค่าแอป Discord',
  slow: 'บริการใช้เวลาตอบสนองตั้งแต่ 1,200 ms',
}

const sampleTime = new Intl.DateTimeFormat('th-TH', {
  day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', second: '2-digit', timeZone: 'Asia/Bangkok',
})

const dayTime = new Intl.DateTimeFormat('th-TH', { day: 'numeric', month: 'short', timeZone: 'Asia/Bangkok' })
const percent = new Intl.NumberFormat('th-TH', { maximumFractionDigits: 1, style: 'percent' })
const liveStates = ['up', 'degraded', 'down', 'unconfigured'] as const
const dailyStates = ['up', 'degraded', 'down', 'unknown'] as const

export function StatusBoard() {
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
      <section className="panel mt-7 flex flex-wrap items-center justify-between gap-5 border-indigo-400/25 bg-indigo-400/[0.055]" aria-labelledby="status-summary">
        <div className="flex min-w-0 items-start gap-3">
          <span className="grid size-11 shrink-0 place-items-center rounded-xl border border-indigo-400/25 bg-indigo-400/10 text-indigo-200"><Activity size={22} aria-hidden /></span>
          <div>
            <h2 id="status-summary" className="text-lg font-semibold">ผลตรวจล่าสุด</h2>
            <div role="status" className="muted mt-1 text-sm">
              {failed && <p className="text-rose-200">โหลดผลตรวจใหม่ไม่สำเร็จ</p>}
              {loading && !sample && 'กำลังตรวจบริการ'}
              {sample && <time dateTime={sample.checkedAt}>{sampleTime.format(new Date(sample.checkedAt))} น. (เวลาไทย)</time>}
            </div>
            {sample && (
              <ul className="mt-2 flex flex-wrap gap-x-3 gap-y-1 text-xs">
                {liveStates.map((state) => <li key={state} className={states[state].text}>{states[state].label} {counts.filter((value) => value === state).length}</li>)}
              </ul>
            )}
          </div>
        </div>
        <button className="button shrink-0" type="button" disabled={loading} onClick={() => void refresh()}>
          <RefreshCw size={16} className={loading ? 'motion-safe:animate-spin' : undefined} aria-hidden /> ตรวจอีกครั้ง
        </button>
      </section>

      <section className="mt-9" aria-labelledby="service-status">
        <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
          <div>
            <h2 id="service-status" className="text-2xl font-semibold">สถานะรายบริการ</h2>
            <p className="muted mt-2 text-sm">
              {history?.mode === 'demo' && <strong className="mr-1.5 text-amber-200">ประวัติ 30 วันเป็นตัวอย่าง</strong>}
              {history?.mode === 'demo' ? 'ผลตรวจล่าสุดเป็นข้อมูลที่วัดจริง' : history?.mode === 'unavailable' ? 'แหล่งประวัติ 30 วันยังไม่ตอบสนอง' : 'ประวัติการตรวจ 30 วันตามเวลาไทย'}
            </p>
          </div>
          <div className="muted flex flex-wrap gap-x-3 gap-y-1 text-xs" role="group" aria-label="ความหมายของแถบประวัติ">
            {dailyStates.map((state) => <Legend key={state} state={state} />)}
          </div>
        </div>
        <div className="grid gap-3">
          {serviceIds.map((id) => <ServiceRow key={id} id={id} probe={sample?.services[id]} days={history?.days} demo={history?.mode === 'demo'} />)}
        </div>
        <p className="muted mt-4 max-w-4xl text-xs leading-relaxed">
          ระบบตรวจอัตโนมัติทุก 30 วินาทีขณะเปิดหน้านี้ ระยะเวลาแฝงวัดจากเซิร์ฟเวอร์ Prism การทดสอบคำสั่ง Discord ที่ลงลายเซ็นและการเล่นเสียงใน Discord ใช้การตรวจแยกต่างหาก
        </p>
      </section>
    </>
  )
}

function Legend({ state }: { state: HistoryState }) {
  return <span className="inline-flex items-center gap-1.5"><span className={`size-2 rounded-sm ${states[state].bar}`} aria-hidden />{states[state].label}</span>
}

function dateLabel(date: string) {
  return dayTime.format(new Date(date))
}

function ServiceRow({ id, probe, days, demo }: { id: ServiceId; probe?: Probe; days?: HistoryDay[]; demo: boolean }) {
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
          <h3 className="font-semibold">{label}</h3>
          <p className="muted mt-1 text-xs">{description}</p>
          <div className="mt-2 flex flex-wrap items-center gap-2.5 text-xs">
            <span className={`inline-flex items-center gap-1.5 rounded-full border px-2 py-0.5 ${status?.text ?? 'text-zinc-300'} ${status?.badge ?? 'border-white/15 bg-white/5'}`}><Marker size={13} aria-hidden />{status?.label ?? 'รอผลตรวจ'}</span>
            <span className="muted font-mono">{probe?.latencyMs != null ? `${probe.latencyMs} ms` : 'ไม่มีค่าเวลาแฝง'}</span>
          </div>
          {probe?.reason && <p className="muted mt-2 text-xs">{reasons[probe.reason]}</p>}
        </div>
      </div>
      <div className="min-w-0">
        <div className="mb-2 flex flex-wrap items-center justify-between gap-2 text-xs">
          <span className="muted">{demo ? '30 วัน · ตัวอย่าง' : 'ย้อนหลัง 30 วัน'}</span>
          <span className="font-mono text-indigo-100">{known.length ? `ปกติ ${percent.format(operational / known.length)} (${operational}/${known.length} วัน)` : 'ไม่มีวันรายงาน'}</span>
        </div>
        <div className="grid grid-cols-[repeat(30,minmax(0,1fr))] gap-0.5 sm:gap-1" aria-hidden>
          {Array.from({ length: historySize }, (_, index) => {
            const day = days?.[index]
            const state = day?.services[id] ?? 'unknown'
            return <span key={index} className={`h-5 rounded-xs sm:h-6 ${states[state].bar}`} title={day ? `${dateLabel(day.date)} · ${states[state].label}` : states[state].label} />
          })}
        </div>
        {days && <details className="mt-2 text-xs">
          <summary className="w-fit text-indigo-200">ดูข้อมูลรายวัน</summary>
          <ul className="mt-2 grid max-h-40 gap-1 overflow-y-auto sm:grid-cols-2">
            {days.map((day) => <li key={day.date} className="muted"><time dateTime={day.date}>{dateLabel(day.date)}</time><span aria-hidden> · </span><span>{states[day.services[id]].label}</span></li>)}
          </ul>
        </details>}
      </div>
    </article>
  )
}

import { ArrowRight, CircleAlert, CircleCheck, CircleHelp, Gift, Ticket } from 'lucide-react'
import Link from '@/components/i18n/link'
import { localize, type Locale } from '@/lib/i18n'
import { dashboardConfig } from '@/lib/dashboard/config'
import { database } from '@/lib/dashboard/database'
import { getLiveOverview } from '@/lib/dashboard/overview-health'
import { getReadiness } from '@/lib/dashboard/readiness-server'
import { readOverviewTodo, relativeTime, setupProgress, type OverviewTodo, type SetupStep } from '@/lib/dashboard/overview-todo'
import type { SqlTag } from '@/lib/dashboard/overview-insights'
import styles from './dashboard.module.css'

type Loaded<T> = { state: 'ready'; value: T } | { state: 'unavailable' | 'unconfigured' }

async function loadTodo(guildId: string): Promise<Loaded<OverviewTodo>> {
  const config = dashboardConfig()
  if (!config) return { state: 'unconfigured' }
  try { return { state: 'ready', value: await readOverviewTodo(database(config) as unknown as SqlTag, guildId) } }
  catch { return { state: 'unavailable' } }
}

function StepChip({ step, serverPath }: { step: SetupStep; serverPath: string }) {
  const Icon = step.status === 'ready' ? CircleCheck : step.status === 'needs-setup' ? CircleAlert : CircleHelp
  return (
    <Link href={`${serverPath}?view=${step.view}`} prefetch={false} className={styles.stepChip} data-status={step.status}>
      <Icon size={14} aria-hidden />{step.name}
    </Link>
  )
}

const count = (value: number | null, locale: Locale) => value === null ? '–' : new Intl.NumberFormat(locale === 'th' ? 'th-TH' : 'en').format(value)

/** The top of Overview: setup progress, the server in four numbers, then what needs a staff member today. */
export async function OverviewSnapshot({ guildId, viewerId, serverPath, locale }: { guildId: string; viewerId: string; serverPath: string; locale: Locale }) {
  const t = (th: string, en: string) => localize(locale, th, en)
  const [live, readiness, todo] = await Promise.all([getLiveOverview(guildId, viewerId), getReadiness(guildId), loadTodo(guildId)])
  const progress = readiness.state === 'ready' ? setupProgress(readiness.value) : null
  const percent = progress && progress.total ? Math.round(progress.ready / progress.total * 100) : 0
  const online = live.gateway.state === 'online'
  const now = Date.now()
  const view = (id: string) => `${serverPath}?view=${id}`

  const tasks: { key: string; icon: typeof Ticket; title: string; detail: string; href: string; tone: 'warn' | 'ok' | 'idle' }[] = []
  if (todo.state === 'ready') {
    const { waitingTickets, openTickets, oldestWaitingAt, giveaways } = todo.value
    if (waitingTickets > 0) tasks.push({ key: 'tickets', icon: Ticket, tone: 'warn', href: view('ticket-history'),
      title: t(`${waitingTickets} Ticket รอทีมงานรับเรื่อง`, `${waitingTickets} ${waitingTickets === 1 ? 'ticket waits' : 'tickets wait'} for staff`),
      detail: oldestWaitingAt ? t(`เก่าที่สุดเปิดเมื่อ ${relativeTime(oldestWaitingAt, now, locale)}`, `Oldest opened ${relativeTime(oldestWaitingAt, now, locale)}`) : '' })
    else if (openTickets > 0) tasks.push({ key: 'tickets', icon: Ticket, tone: 'idle', href: view('ticket-history'),
      title: t(`${openTickets} Ticket กำลังดูแลอยู่`, `${openTickets} ${openTickets === 1 ? 'ticket' : 'tickets'} in progress`), detail: t('ทีมงานรับเรื่องแล้วทั้งหมด', 'Every ticket has been claimed') })
    for (const giveaway of giveaways) tasks.push({ key: `giveaway-${giveaway.id}`, icon: Gift, tone: 'idle', href: view('giveaways'),
      title: Date.parse(giveaway.endsAt) <= now
        ? t(`Giveaway “${giveaway.prize}” หมดเวลาแล้ว ยังไม่ได้ประกาศผล`, `Giveaway “${giveaway.prize}” has ended but no winner is announced`)
        : t(`Giveaway “${giveaway.prize}” จบ ${relativeTime(giveaway.endsAt, now, locale)}`, `Giveaway “${giveaway.prize}” ends ${relativeTime(giveaway.endsAt, now, locale)}`),
      detail: t(`เข้าร่วมแล้ว ${giveaway.entries} คน`, `${giveaway.entries} ${giveaway.entries === 1 ? 'entry' : 'entries'}`) })
  }
  const stuck = progress?.steps.filter(step => step.status === 'needs-setup') ?? []
  if (stuck.length) tasks.push({ key: 'setup', icon: CircleAlert, tone: 'warn', href: view(stuck[0]!.view),
    title: t(`${stuck.length} โมดูลยังตั้งค่าไม่ครบ`, `${stuck.length} ${stuck.length === 1 ? 'module needs' : 'modules need'} setup`),
    detail: stuck.slice(0, 3).map(step => step.name).join(', ') + (stuck.length > 3 ? t(` และอีก ${stuck.length - 3}`, ` and ${stuck.length - 3} more`) : '') })

  const stats = [
    { label: t('สมาชิก', 'Members'), value: count(live.members, locale) },
    { label: t('ออนไลน์', 'Online'), value: count(live.online, locale) },
    { label: t('Ticket ที่เปิดอยู่', 'Open tickets'), value: todo.state === 'ready' ? count(todo.value.openTickets, locale) : '–' },
    { label: t('บูสต์', 'Boosts'), value: count(live.boosts, locale) },
  ]

  return (
    <section aria-labelledby="overview-snapshot-title" className="panel fui-sec scroll-mt-24">
      <div className="hd">
        <h3 id="overview-snapshot-title">{t('ภาพรวมเซิร์ฟเวอร์', 'Server at a glance')}</h3>
        <span className={styles.liveChip} data-tone={online ? 'ok' : 'idle'}>
          <span className={styles.dot} data-tone={online ? 'ok' : live.gateway.state === 'offline' ? 'bad' : undefined} aria-hidden />
          {online ? t('บอทออนไลน์', 'Bot online') : live.gateway.state === 'offline' ? t('บอทออฟไลน์', 'Bot offline') : t('ยังไม่มีรายงานจากบอท', 'No report from the bot')}
          {online && live.gateway.latencyMs !== null && <span className="muted">· {live.gateway.latencyMs} ms</span>}
        </span>
      </div>
      <div className={`bd ${styles.snapshot}`}>
      <p className="muted text-sm">{progress
        ? progress.total ? t(`พร้อมใช้งาน ${progress.ready} จาก ${progress.total} โมดูลที่เปิดไว้`, `${progress.ready} of ${progress.total} turned-on modules ready`)
          : t('ยังไม่ได้เปิดโมดูลไหน เริ่มจากหน้า All settings', 'No modules are on yet. Start from All settings.')
        : t('ตรวจความพร้อมไม่ได้ในตอนนี้', 'Readiness can’t be checked right now')}</p>

      {progress && progress.total > 0 && <>
        <div className={styles.progress} role="progressbar" aria-valuemin={0} aria-valuemax={progress.total} aria-valuenow={progress.ready}
          aria-label={t('ความพร้อมของโมดูล', 'Module readiness')}><span style={{ inlineSize: `${percent}%` }} /></div>
        <div className={styles.stepChips}>
          {progress.steps.slice(0, 12).map(step => <StepChip key={step.id} step={step} serverPath={serverPath} />)}
          {progress.steps.length > 12 && <Link href={view('setup')} prefetch={false} className={styles.stepChip}>+{progress.steps.length - 12}</Link>}
        </div>
      </>}

      <dl className={styles.statGrid}>
        {stats.map(stat => <div key={stat.label}>
          <dt className={styles.statLabel}>{stat.label}</dt>
          <dd className={styles.statValue}>{stat.value}</dd>
        </div>)}
      </dl>

      <div>
        <h3 className="text-sm font-semibold">{t('ต้องจัดการ', 'To do')}{tasks.length > 0 && <span className="muted font-normal"> · {tasks.length}</span>}</h3>
        {todo.state === 'unavailable' && <p className="muted mt-2 text-sm" role="status">{t('โหลด Ticket และ Giveaway ไม่ได้ในตอนนี้', 'Tickets and giveaways can’t be loaded right now.')}</p>}
        {tasks.length === 0 ? todo.state !== 'unavailable' && (
          <p className="mt-2 flex items-center gap-2 text-sm text-emerald-200" role="status"><CircleCheck size={16} aria-hidden />{t('ไม่มีงานค้าง เรียบร้อยดี', 'Nothing waiting. All clear.')}</p>
        ) : (
          <ul className={styles.rowList}>
            {tasks.map(({ key, icon: Icon, title, detail, href, tone }) => <li key={key}>
              <div className="flex min-w-0 items-start gap-2.5">
                <Icon size={16} aria-hidden className={`mt-0.5 shrink-0 ${tone === 'warn' ? 'text-amber-200' : 'text-zinc-400'}`} />
                <div className="min-w-0">
                  <p className="break-words text-sm font-medium">{title}</p>
                  {detail && <p className="muted break-words text-sm">{detail}</p>}
                </div>
              </div>
              <Link href={href} prefetch={false} className={styles.rowLink}>{t('เปิด', 'Open')} <ArrowRight size={14} aria-hidden /></Link>
            </li>)}
          </ul>
        )}
      </div>
      </div>
    </section>
  )
}

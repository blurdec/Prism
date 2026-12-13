import { getLocale } from '@/lib/site-locale'
import Link from 'next/link'
import { Notice } from './form-kit'
import { MemberPicker } from './member-picker'
import { auditEventLabel } from './guild-details'
import { dashboardConfig } from '@/lib/dashboard/config'
import { activityGroups, parseActivityFilters, type ActivityQuery } from '@/lib/dashboard/activity-filters'
import { readActivityPage } from '@/lib/dashboard/activity-log'

const dateFormat = new Intl.DateTimeFormat('en', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'Asia/Bangkok' })

export async function ActivityLog({ guildId, serverPath, query }: { guildId: string; serverPath: string; query: ActivityQuery }) {
  const locale = await getLocale()
  const t = (th: string, en: string) => locale === 'th' ? th : en
  const labels: Record<string, string> = { all: 'ทั้งหมด', settings: 'ตั้งค่าและแก้ไขเซิร์ฟเวอร์', alerts: 'ทดสอบแจ้งเตือน', safety: 'ดูแลและความปลอดภัย', tickets: 'ทิกเก็ต', community: 'ชุมชนและระบบอัตโนมัติ' }
  const root = serverPath + '?view=activity'
  const parsed = parseActivityFilters(query)
  const current = parsed ?? parseActivityFilters({})!
  const config = dashboardConfig()
  const data = config && parsed ? await readActivityPage(config, guildId, parsed).catch(() => null) : null

  function pageLink(before?: string, newer = false) {
    const params = new URLSearchParams({ view: 'activity', group: current.group, days: String(current.days) })
    if (before) params.set(newer ? 'after' : 'before', before)
    if (current.actorId) params.set('actor', current.actorId)
    return serverPath + '?' + params
  }

  return <div className="grid min-w-0 gap-4">
    <form method="get" action={serverPath} className="grid min-w-0 gap-3 rounded-xl border border-white/10 p-3 sm:grid-cols-3">
      <input type="hidden" name="view" value="activity" />
      <label className="grid min-w-0 gap-1 text-sm">{t('ประเภทกิจกรรม', 'Activity type')}
        <select className="field min-h-11 w-full" name="group" defaultValue={current.group}>
          {Object.entries(activityGroups).map(([key, type]) => <option key={key} value={key}>{t(labels[key] ?? type.label, type.label)}</option>)}
        </select>
      </label>
      <label className="grid min-w-0 gap-1 text-sm">{t('ช่วงเวลา', 'Date range')}
        <select className="field min-h-11 w-full" name="days" defaultValue={current.days}>
          {[7, 30, 90].map(days => <option key={days} value={days}>{t(`${days} วันที่ผ่านมา`, `Last ${days} days`)}</option>)}
        </select>
      </label>
      <MemberPicker key={current.actorId ?? ''} guildId={guildId} label={t('ผู้ดำเนินการ', 'Done by')} name="actor" defaultValue={current.actorId ?? ''} placeholder={t('ทุกคน', 'Anyone')} />
      <div className="flex flex-wrap gap-2 sm:col-span-3">
        <button className="button button-primary min-h-11" type="submit">{t('กรองรายการ', 'Apply filters')}</button>
        <Link className="button min-h-11" href={root}>{t('ล้างตัวกรอง', 'Clear filters')}</Link>
      </div>
    </form>
    {!parsed ? <Notice tone="error">The activity filters were invalid. Choose a type and date range to try again.</Notice>
      : !data ? <Notice tone="error">Could not load the activity log. Apply the filters again to retry.</Notice>
      : !data.entries.length ? <Notice>{t('ไม่พบกิจกรรมตามตัวกรอง', 'No recorded activity matches these filters.')}</Notice>
      : <ul className="divide-y divide-white/10 rounded-xl border border-white/10">
        {data.entries.map(entry => <li className="flex flex-wrap justify-between gap-x-4 gap-y-1 p-3 text-sm" key={entry.id}>
          <div className="min-w-0 break-words">
            <p>{auditEventLabel(entry.eventType, locale)}</p>
            <p className="muted text-xs">{entry.actorId ? t('ผู้ดำเนินการ ', 'Actor ') + entry.actorId : t('ไม่ได้บันทึกผู้ดำเนินการ', 'No actor recorded')}</p>
          </div>
          <time className="muted text-xs" dateTime={entry.createdAt}>{dateFormat.format(new Date(entry.createdAt))} ICT</time>
        </li>)}
      </ul>}
    {data && (current.before || current.after || data.next) && <nav className="flex flex-wrap gap-2" aria-label="Activity log pages">
      {data.previous && <Link className="button min-h-11" href={pageLink(data.previous, true)} prefetch={false}>{t('หน้าก่อนหน้า', 'Newer activity')}</Link>}
      {(current.before || current.after) && <Link className="button min-h-11" href={pageLink()} prefetch={false}>{t('หน้าแรก', 'Newest activity')}</Link>}
      {data.next && <Link className="button min-h-11" href={pageLink(data.next)} prefetch={false}>{t('หน้าถัดไป', 'Older activity')}</Link>}
    </nav>}
  </div>
}

'use client'

import { useState } from 'react'
import { dashboardFeatureGroups, type DashboardFeatureState } from '@/components/dashboard/feature-library-data'
import { useLocale } from '@/components/i18n/locale-provider'
import { localize } from '@/lib/i18n'

const publicModulePages: Record<string, string> = {
  commands: '/commands',
  music: '/features/music',
  'server-setup': '/features/rooms',
  tickets: '/features/tickets',
}

/** The concept's feature library: category segments, then a `.fgrid` of `.panel.feat` cards per group. */
export function FeatureGrid() {
  const locale = useLocale()
  const t = (th: string, en: string) => localize(locale, th, en)
  const [category, setCategory] = useState('All')
  const total = dashboardFeatureGroups.reduce((sum, group) => sum + group.features.length, 0)
  const chip = (state: DashboardFeatureState) => state === 'available' ? <span className="chip ok"><i />{t('พร้อมใช้', 'Available')}</span>
    : state === 'setup' ? <span className="chip"><i />{t('ต้องตั้งค่า', 'Requires setup')}</span>
    : <span className="chip mu"><i />{t('กำลังพัฒนา', 'Planned')}</span>

  return (
    <>
      <div className="seg" role="group" aria-label={t('หมวดหมู่', 'Category')}>
        {[{ title: 'All', count: total }, ...dashboardFeatureGroups.map(group => ({ title: group.title, count: group.features.length }))].map(item => (
          <button key={item.title} type="button" className={item.title === category ? 'on' : undefined} aria-pressed={item.title === category} onClick={() => setCategory(item.title)}>
            {item.title === 'All' ? t('ทั้งหมด', 'All') : item.title}<span>{item.count}</span>
          </button>
        ))}
      </div>
      <div style={{ marginTop: 36 }}>
        {dashboardFeatureGroups.filter(group => category === 'All' || group.title === category).map(group => (
          <div key={group.title} className="grp">
            <h3>{group.title}</h3>
            <div className="fgrid">
              {group.features.map(feature => {
                const href = feature.href ?? (feature.view && publicModulePages[feature.view])
                const body = <><div className="t"><h3>{feature.title}</h3>{chip(feature.state)}</div><p>{feature.description}</p></>
                return href ? <a key={feature.title} className="panel feat" href={href}>{body}</a> : <article key={feature.title} className="panel feat">{body}</article>
              })}
            </div>
          </div>
        ))}
      </div>
    </>
  )
}


'use client'

import { ArrowUpRight, Search } from 'lucide-react'
import { useState } from 'react'
import Link from '@/components/i18n/link'
import { dashboardFeatureGroups, featureStates, type DashboardFeatureState } from './feature-library-data'
import styles from './dashboard.module.css'

export function FeatureLibrary({ serverPath }: { serverPath: string }) {
  const [query, setQuery] = useState('')
  const [state, setState] = useState<DashboardFeatureState | ''>('')
  const term = query.trim().toLowerCase()
  const groups = dashboardFeatureGroups.map(group => ({
    title: group.title,
    features: group.features.filter(feature =>
      (!state || feature.state === state) &&
      (!term || `${feature.title} ${feature.description} ${group.title}`.toLowerCase().includes(term)),
    ),
  })).filter(group => group.features.length)
  const count = groups.reduce((total, group) => total + group.features.length, 0)

  return (
    <div className="min-w-0 space-y-6">
      <div className={styles.featureFilters}>
        <label className="grid min-w-0 gap-1.5 text-sm font-medium">
          Search features
          <span className="relative block">
            <Search size={17} aria-hidden className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-indigo-200" />
            <input type="search" className="field min-h-11 w-full pl-10!" placeholder="Welcome, tickets, YouTube…" value={query} onChange={event => setQuery(event.target.value)} />
          </span>
        </label>
        <label className="grid min-w-0 gap-1.5 text-sm font-medium">
          Availability
          <select className="field min-h-11 w-full" value={state} onChange={event => setState(event.target.value as typeof state)}>
            <option value="">All features</option>
            {Object.entries(featureStates).map(([key, option]) => <option key={key} value={key}>{option.label}</option>)}
          </select>
        </label>
      </div>
      <p className="muted text-sm" role="status">{count} {count === 1 ? 'feature' : 'features'}</p>
      {groups.map(group => (
        <section key={group.title} className="min-w-0 space-y-2.5">
          <h3 className="text-base font-semibold">{group.title}</h3>
          <ul className={styles.featureGrid}>
            {group.features.map(feature => {
              const href = feature.view ? `${serverPath}?view=${feature.view}` : feature.href
              const availability = featureStates[feature.state]
              return (
                <li key={feature.title} className={styles.featureCard}>
                  <div className="flex flex-wrap items-start justify-between gap-x-2 gap-y-1">
                    <h4 className="min-w-0 text-sm leading-snug font-semibold">{feature.title}</h4>
                    <span className={`inline-flex rounded-md border px-1.5 py-0.5 text-xs ${availability.style}`}>{availability.label}</span>
                  </div>
                  <p className="muted mt-1 text-sm leading-relaxed">{feature.description}</p>
                  {href && <Link href={href} prefetch={false} className="mt-auto inline-flex min-h-11 w-fit items-center gap-1 pt-1 text-sm font-medium text-indigo-200 hover:text-white" aria-label={`Open ${feature.title}`}>
                    Open <ArrowUpRight size={14} aria-hidden />
                  </Link>}
                </li>
              )
            })}
          </ul>
        </section>
      ))}
      {count === 0 && <p className="muted rounded-lg border border-dashed border-white/15 p-4 text-sm">Try a different search or choose All features.</p>}
    </div>
  )
}

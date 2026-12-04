'use client'

import Link from 'next/link'
import { useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'
import { Search } from 'lucide-react'
import { guideGroups, guidePath, guides } from '@/lib/docs'

const oldSections: Record<string, string> = {
  setup: 'dashboard', twitch: 'live-alerts', changelog: 'changelog',
  roadmap: 'availability', support: 'support', security: 'permissions',
}

export function DocsMenu({ active }: { active: string }) {
  const [query, setQuery] = useState('')
  const [category, setCategory] = useState('')
  const router = useRouter()
  const term = query.trim().toLowerCase()
  const groups = category ? guideGroups.filter(group => group.title === category) : guideGroups
  const visible = new Set(groups.flatMap(group => group.slugs))
  const results = guides.filter(guide => visible.has(guide.slug) && [
    guide.title, guide.summary, ...guide.sections.flatMap(section => [section.title, section.body]),
    ...(guide.reference?.map(entry => entry.name + ' ' + entry.description) ?? []),
  ].join(' ').toLowerCase().includes(term))

  useEffect(() => {
    if (active !== 'getting-started') return
    const oldSection = oldSections[window.location.hash.slice(1)]
    if (oldSection) router.replace(guidePath(oldSection))
  }, [active, router])

  return <nav className="guide-nav" aria-label="Documentation topics">
    <label className="guide-search">
      <Search size={17} aria-hidden />
      <span className="sr-only">Search docs</span>
      <input type="search" value={query} onChange={event => setQuery(event.target.value)} placeholder="Search docs" />
    </label>
    <label className="grid gap-1 text-sm">Guide category
      <select className="field min-h-11 w-full" value={category} onChange={event => setCategory(event.target.value)}>
        <option value="">All categories</option>
        {guideGroups.map(group => <option key={group.title} value={group.title}>{group.title}</option>)}
      </select>
    </label>
    {!results.length && <p className="muted text-sm" role="status">No matching guides.</p>}
    {groups.map(group => {
      const entries = results.filter(guide => group.slugs.includes(guide.slug))
      return entries.length > 0 && <div key={group.title} className="guide-group">
        <p>{group.title}</p>
        <ul>{entries.map(guide => <li key={guide.slug}><Link onClick={() => setQuery('')} href={guidePath(guide.slug)} aria-current={active === guide.slug ? 'page' : undefined}>{guide.title}</Link></li>)}</ul>
      </div>
    })}
  </nav>
}

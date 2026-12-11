'use client'

import Link from 'next/link'
import { useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'
import { guideGroups, guidePath, guides } from '@/lib/docs'

const oldSections: Record<string, string> = {
  setup: 'dashboard', twitch: 'live-alerts', changelog: 'changelog',
  roadmap: 'availability', support: 'support', security: 'permissions',
}

export function DocsMenu({ active }: { active: string }) {
  const [query, setQuery] = useState('')
  const router = useRouter()
  const term = query.trim().toLowerCase()
  const visible = new Set(guideGroups.flatMap(group => group.slugs))
  const results = guides.filter(guide => visible.has(guide.slug) && [
    guide.title, guide.summary, ...guide.sections.flatMap(section => [section.title, section.body]),
    ...(guide.reference?.map(entry => entry.name + ' ' + entry.description) ?? []),
  ].join(' ').toLowerCase().includes(term))

  useEffect(() => {
    if (active !== 'getting-started') return
    const oldSection = oldSections[window.location.hash.slice(1)]
    if (oldSection) router.replace(guidePath(oldSection))
  }, [active, router])

  return <nav className="dnav" aria-label="Documentation topics">
    <label className="field"><svg aria-hidden="true"><use href="#i-search" /></svg>
      <input type="search" value={query} onChange={event => setQuery(event.target.value)} placeholder="ค้นหาคู่มือ" aria-label="ค้นหาคู่มือ" />
    </label>
    {!results.length && <p className="note" role="status">ไม่พบคู่มือที่ตรงกัน</p>}
    {guideGroups.map(group => {
      const entries = results.filter(guide => group.slugs.includes(guide.slug))
      return entries.length > 0 && <div key={group.title}>
        <h4>{group.title}</h4>
        {entries.map(guide => <Link key={guide.slug} onClick={() => setQuery('')} href={guidePath(guide.slug)} className={active === guide.slug ? 'on' : undefined} aria-current={active === guide.slug ? 'page' : undefined}>{guide.title}</Link>)}
      </div>
    })}
  </nav>
}

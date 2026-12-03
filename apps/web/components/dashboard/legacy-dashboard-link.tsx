'use client'

import { useEffect } from 'react'
import { useRouter } from 'next/navigation'

export function LegacyDashboardLink({ path, views }: { path: string; views: string[] }) {
  const router = useRouter()
  useEffect(() => {
    const legacyView = window.location.hash.slice(1)
    if (!window.location.search && views.includes(legacyView)) router.replace(`${path}?view=${legacyView}`)
  }, [path, router, views])
  return null
}

type SectionGroup = { title: string; items: { id: string; label: string }[] }

export function DashboardSectionPicker({ path, active, groups }: { path: string; active: string; groups: SectionGroup[] }) {
  const router = useRouter()
  return <label className="block lg:hidden">
    <span className="mb-1 block text-sm text-zinc-300">Dashboard section</span>
    <select className="field w-full" value={active} onChange={event => router.push(`${path}?view=${event.target.value}`)}>
      {groups.map(group => <optgroup key={group.title} label={group.title}>
        {group.items.map(item => <option key={item.id} value={item.id}>{item.label}</option>)}
      </optgroup>)}
    </select>
  </label>
}

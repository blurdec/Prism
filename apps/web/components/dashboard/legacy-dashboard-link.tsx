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

'use client'

import { Activity } from 'lucide-react'
import { useEffect, useRef } from 'react'

export function EntranceSplash({ label }: { label: string }) {
  const splash = useRef<HTMLDivElement>(null)

  useEffect(() => {
    function dismiss() {
      splash.current?.setAttribute('data-ready', '')
    }

    if (document.readyState !== 'loading') {
      dismiss()
      return
    }

    document.addEventListener('DOMContentLoaded', dismiss, { once: true })
    return () => document.removeEventListener('DOMContentLoaded', dismiss)
  }, [])

  return (
    <div ref={splash} className="entrance-splash" aria-hidden="true">
      <div className="entrance-splash-content">
        <span className="entrance-splash-mark"><Activity size={33} strokeWidth={2} /></span>
        <p className="entrance-splash-name">Prism<span>.</span></p>
        <p className="entrance-splash-label">{label}</p>
        <span className="entrance-splash-track" />
      </div>
    </div>
  )
}

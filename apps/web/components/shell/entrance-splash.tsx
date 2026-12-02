'use client'

import Image from 'next/image'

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
        <div className="entrance-splash-stage">
          <span className="entrance-splash-orbit entrance-splash-orbit-back"><i /></span>
          <Image unoptimized src="/brand/prism-original.png" alt="" width={1280} height={1004} className="entrance-splash-art" />
          <span className="entrance-splash-orbit entrance-splash-orbit-front"><i /></span>
        </div>
        <p className="entrance-splash-name">Prism<span>.</span></p>
        <p className="entrance-splash-label">{label}</p>
        <span className="entrance-splash-track" />
      </div>
    </div>
  )
}

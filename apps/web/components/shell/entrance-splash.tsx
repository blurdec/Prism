'use client'

import { useEffect, useRef, useState } from 'react'

const loadingSteps = [
  'Initializing systems...',
  'Preparing community tools...',
  'Establishing secure connections...',
  'Almost ready...',
]

export function EntranceSplash({ label }: { label: string }) {
  const splash = useRef<HTMLDivElement>(null)
  const [step, setStep] = useState(0)

  useEffect(() => {
    const startedAt = Date.now()
    let ready = document.readyState === 'complete'
    let dismissed = false
    let minimumTimer: ReturnType<typeof setTimeout> | undefined
    let fallbackTimer: ReturnType<typeof setTimeout> | undefined

    const dismiss = () => {
      if (dismissed) return
      const remaining = Math.max(0, 2300 - (Date.now() - startedAt))
      minimumTimer = setTimeout(() => {
        if (dismissed) return
        dismissed = true
        splash.current?.setAttribute('data-ready', '')
      }, remaining)
    }

    const onLoad = () => {
      ready = true
      dismiss()
    }

    const stepTimer = setInterval(() => {
      setStep((current) => (current + 1) % loadingSteps.length)
    }, 900)

    if (ready) dismiss()
    else window.addEventListener('load', onLoad, { once: true })

    fallbackTimer = setTimeout(dismiss, 5200)

    return () => {
      dismissed = true
      clearInterval(stepTimer)
      if (minimumTimer) clearTimeout(minimumTimer)
      if (fallbackTimer) clearTimeout(fallbackTimer)
      window.removeEventListener('load', onLoad)
    }
  }, [])

  return (
    <div ref={splash} className="entrance-splash" aria-hidden="true">
      <div className="entrance-splash-frame">
        <div className="entrance-splash-content">
          <div className="entrance-splash-system" aria-hidden="true">
            <span className="entrance-splash-grid" />
            <span className="entrance-splash-ring entrance-splash-ring-outer"><i /></span>
            <span className="entrance-splash-ring entrance-splash-ring-middle"><i /></span>
            <span className="entrance-splash-ring entrance-splash-ring-inner"><i /></span>
            <span className="entrance-splash-core"><i /></span>
            <span className="entrance-splash-scan" />
            <span className="entrance-splash-node entrance-splash-node-one" />
            <span className="entrance-splash-node entrance-splash-node-two" />
            <span className="entrance-splash-node entrance-splash-node-three" />
          </div>
          <p className="entrance-splash-preparing">Preparing your world</p>
          <p className="entrance-splash-label">{step === 0 ? label : loadingSteps[step]}</p>
          <div className="entrance-splash-progress" role="presentation"><span /></div>
        </div>
      </div>
    </div>
  )
}

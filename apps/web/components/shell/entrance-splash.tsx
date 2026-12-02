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
          <div className="entrance-splash-assembly" aria-hidden="true">
            <span className="entrance-splash-ribbon entrance-splash-ribbon-top" />
            <span className="entrance-splash-ribbon entrance-splash-ribbon-bottom" />
            <div className="entrance-splash-glass-stack">
              <span className="entrance-splash-glass entrance-splash-glass-back" />
              <span className="entrance-splash-glass entrance-splash-glass-mid" />
              <span className="entrance-splash-glass entrance-splash-glass-front" />
              <span className="entrance-splash-glint" />
            </div>
            <span className="entrance-splash-light entrance-splash-light-one" />
            <span className="entrance-splash-light entrance-splash-light-two" />
          </div>
          <p className="entrance-splash-preparing">Preparing your world</p>
          <p className="entrance-splash-label">{step === 0 ? label : loadingSteps[step]}</p>
          <div className="entrance-splash-progress" role="presentation"><span /></div>
          <div className="entrance-splash-indicators" aria-hidden="true">
            <i /><i /><i />
          </div>
        </div>
      </div>
    </div>
  )
}

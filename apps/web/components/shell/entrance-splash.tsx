'use client'

import { useEffect, useRef, useState } from 'react'

const loadingSteps = [
  { name: 'SYSTEM', message: 'Initializing Prism systems...' },
  { name: 'RESOURCES', message: 'Preparing community tools...' },
  { name: 'COMMUNITY', message: 'Establishing secure connections...' },
]

export function EntranceSplash({ label }: { label: string }) {
  const splash = useRef<HTMLDivElement>(null)
  const [progress, setProgress] = useState(8)
  const [step, setStep] = useState(0)

  useEffect(() => {
    const startedAt = Date.now()
    let dismissed = false
    let minimumTimer: ReturnType<typeof setTimeout> | undefined

    const progressTimer = setInterval(() => {
      const elapsed = Date.now() - startedAt
      setProgress(Math.min(92, Math.round(8 + (elapsed / 5600) * 84)))
      setStep(Math.min(2, Math.floor(elapsed / 1800)))
    }, 100)

    const dismiss = () => {
      if (dismissed) return
      const remaining = Math.max(0, 1800 - (Date.now() - startedAt))
      minimumTimer = setTimeout(() => {
        if (dismissed) return
        dismissed = true
        setProgress(100)
        splash.current?.setAttribute('data-ready', '')
      }, remaining)
    }

    if (document.readyState === 'complete') dismiss()
    else window.addEventListener('load', dismiss, { once: true })

    const fallbackTimer = setTimeout(dismiss, 5600)

    return () => {
      dismissed = true
      clearInterval(progressTimer)
      clearTimeout(fallbackTimer)
      if (minimumTimer) clearTimeout(minimumTimer)
      window.removeEventListener('load', dismiss)
    }
  }, [])

  const currentStep = loadingSteps[step] ?? { name: 'SYSTEM', message: 'Initializing Prism systems...' }

  return (
    <div ref={splash} className="entrance-splash" aria-hidden="true">
      <div className="entrance-splash-grid" />
      <div className="entrance-splash-corner entrance-splash-corner-tl" />
      <div className="entrance-splash-corner entrance-splash-corner-tr" />
      <div className="entrance-splash-corner entrance-splash-corner-bl" />
      <div className="entrance-splash-corner entrance-splash-corner-br" />

      <div className="entrance-splash-frame">
        <div className="entrance-splash-content">
          <div className="entrance-splash-assembly" aria-hidden="true">
            <span className="entrance-splash-cross entrance-splash-cross-left" />
            <span className="entrance-splash-cross entrance-splash-cross-right" />
            <span className="entrance-splash-microdots" />
            <span className="entrance-splash-bracket entrance-splash-bracket-one" />
            <span className="entrance-splash-bracket entrance-splash-bracket-two" />
            <div className="entrance-splash-panels">
              <span className="entrance-splash-panel entrance-splash-panel-back" />
              <span className="entrance-splash-panel entrance-splash-panel-mid" />
              <span className="entrance-splash-panel entrance-splash-panel-front" />
              <span className="entrance-splash-scanline" />
              <span className="entrance-splash-scan-glow" />
            </div>
          </div>

          <div className="entrance-splash-heading-wrap">
            <span className="entrance-splash-heading-bracket entrance-splash-heading-bracket-left" />
            <h1 className="entrance-splash-preparing">
              <span>PREPARING</span>
              <span>YOUR WORLD</span>
            </h1>
            <span className="entrance-splash-heading-bracket entrance-splash-heading-bracket-right" />
          </div>

          <p className="entrance-splash-label">
            <span className="entrance-splash-label-line" />
            {step === 0 && label ? label : currentStep.message}
            <span className="entrance-splash-label-line" />
          </p>

          <div className="entrance-splash-progress-row">
            <div className="entrance-splash-progress" role="presentation">
              <span style={{ width: `${progress}%` }} />
            </div>
            <span className="entrance-splash-percent">{progress}%</span>
          </div>

          <div className="entrance-splash-stages">
            {loadingSteps.map((item, index) => (
              <span
                className={index === step ? 'entrance-splash-stage is-active' : 'entrance-splash-stage'}
                key={item.name}
              >
                <i />
                {item.name}
              </span>
            ))}
          </div>
        </div>
      </div>
    </div>
  )
}

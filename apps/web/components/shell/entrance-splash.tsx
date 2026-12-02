'use client'

import { useEffect, useRef, useState } from 'react'

const loadingSteps = [
  'Preparing your world...',
  'Loading community tools...',
  'Connecting the experience...',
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
      const remaining = Math.max(0, 1900 - (Date.now() - startedAt))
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
    }, 850)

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
        <span className="entrance-splash-star entrance-splash-star-one">✦</span>
        <span className="entrance-splash-star entrance-splash-star-two">✧</span>
        <div className="entrance-splash-content">
          <div className="entrance-splash-stage">
            <span className="entrance-splash-orbit entrance-splash-orbit-back"><i /></span>
            <span className="entrance-splash-halo" />
            <img src="/brand/prism-original.png" alt="" width={1280} height={1004} className="entrance-splash-art" />
            <span className="entrance-splash-orbit entrance-splash-orbit-front"><i /></span>
          </div>
          <p className="entrance-splash-name">Prism<span>.</span></p>
          <p className="entrance-splash-tagline">MUSIC FOR YOUR COMMUNITY</p>
          <p className="entrance-splash-preparing">Preparing your world</p>
          <p className="entrance-splash-label">{step === 0 ? label : loadingSteps[step]}</p>
          <div className="entrance-splash-progress" role="presentation">
            <span />
          </div>
          <div className="entrance-splash-footer">
            <span>MUSIC</span><i /> <span>COMMUNITY</span><i /> <span>TOOLS</span>
          </div>
        </div>
      </div>
    </div>
  )
}

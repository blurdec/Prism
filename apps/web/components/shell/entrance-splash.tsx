'use client'

import { useEffect, useRef, useState } from 'react'
import { PrismLogotype } from './prism-mark'
import { startLightField } from './light-field'

const LOG: [string, string, string][] = [
  ['LINK', 'discord.gateway', 'OK'],
  ['LOAD', 'slash.registry', 'OK'],
  ['SYNC', 'music.node', 'OK'],
  ['READ', 'live.alerts', 'OK'],
  ['MOUNT', 'card.ledger', 'OK'],
  ['REFRACT', 'spectral.core', 'LOCK'],
]

const MIN_MS = 1800
const FALLBACK_MS = 5600
export function EntranceSplash() {
  const splash = useRef<HTMLDivElement>(null)
  const canvas = useRef<HTMLCanvasElement>(null)
  const progressRef = useRef(0)
  const skipRef = useRef<() => void>(() => {})
  const [progress, setProgress] = useState(0)

  useEffect(() => {
    if (document.documentElement.hasAttribute('data-splash-seen')) return
    try { sessionStorage.setItem('prism-splash', '1') } catch { /* private mode: the splash just plays again */ }
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    const startedAt = Date.now()
    let dismissed = false
    let minimumTimer: ReturnType<typeof setTimeout> | undefined

    const field = canvas.current ? startLightField(canvas.current, { getAssembly: () => progressRef.current / 100, reduced }) : null
    const stopField = () => field?.stop()

    const progressTimer = setInterval(() => {
      if (dismissed) return
      const elapsed = Date.now() - startedAt
      const next = Math.min(92, Math.round((elapsed / 3200) * 92))
      progressRef.current = next
      setProgress(next)
    }, 60)

    const finish = () => {
      if (dismissed) return
      dismissed = true
      progressRef.current = 100
      setProgress(100)
      splash.current?.setAttribute('data-ready', '')
      setTimeout(stopField, 700)
    }
    skipRef.current = finish

    const dismiss = () => {
      if (dismissed) return
      const remaining = Math.max(0, MIN_MS - (Date.now() - startedAt))
      minimumTimer = setTimeout(finish, remaining)
    }

    if (document.readyState === 'complete') dismiss()
    else window.addEventListener('load', dismiss, { once: true })

    const fallbackTimer = setTimeout(dismiss, FALLBACK_MS)

    return () => {
      dismissed = true
      stopField()
      clearInterval(progressTimer)
      clearTimeout(fallbackTimer)
      if (minimumTimer) clearTimeout(minimumTimer)
      window.removeEventListener('load', dismiss)
    }
  }, [])

  const stage = progress < 35 ? 'CALIBRATING LIGHT' : progress < 75 ? 'SPLITTING SPECTRUM' : 'LOCKING TARGETS'

  return (
    <div ref={splash} className="entrance-splash" role="status" aria-label="Loading Prism">
      <canvas ref={canvas} className="entrance-splash-field" aria-hidden="true" />
      <div className="entrance-splash-vignette" aria-hidden="true" />
      <i className="entrance-splash-corner entrance-splash-corner-tl" aria-hidden="true" />
      <i className="entrance-splash-corner entrance-splash-corner-tr" aria-hidden="true" />
      <i className="entrance-splash-corner entrance-splash-corner-bl" aria-hidden="true" />
      <i className="entrance-splash-corner entrance-splash-corner-br" aria-hidden="true" />

      <div className="entrance-splash-top" aria-hidden="true">
        <span>PX/DATA SOURCE · PRISM.CORE</span>
        <span>SPECTRAL BLOOM</span>
      </div>

      <ul className="entrance-splash-log" aria-hidden="true">
        {LOG.map(([verb, target, state], i) => (
          <li key={target} data-on={progress > (i / LOG.length) * 85 ? '' : undefined}>
            {verb.padEnd(8, ' ')}{target} <em>{state}</em>
          </li>
        ))}
      </ul>

      <div className="entrance-splash-center">
        <PrismLogotype height={124} className="entrance-splash-logo" />
        <span className="entrance-splash-sub" aria-hidden="true">COMMUNITY SYSTEM</span>
        <div className="entrance-splash-row" aria-hidden="true">
          <span>{stage}</span>
          <span>{String(progress).padStart(3, '0')}%</span>
        </div>
        <div className="entrance-splash-bar" aria-hidden="true"><span style={{ width: `${progress}%` }} /></div>
        <div className="entrance-splash-row" aria-hidden="true">
          <span>REFRACTION</span>
          <span>{((progress / 100) * 1.618).toFixed(3)}</span>
        </div>
      </div>

      <button type="button" className="entrance-splash-skip" onClick={() => skipRef.current()}>Skip</button>
    </div>
  )
}

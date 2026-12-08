'use client'

import { useEffect, useRef, useState } from 'react'
import { PrismLogotype } from './prism-mark'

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
const SPECTRUM = ['#7ff3ff', '#9fb4ff', '#c79bff', '#ff7bd8', '#ffffff']

type Particle = { u: number; v: number; sx: number; sy: number; sz: number; c: string; r: number }

/** Particle light-form + HUD, drawn on a 2D canvas so the splash needs no WebGL. */
function startField(canvas: HTMLCanvasElement, getAssembly: () => number, reduced: boolean) {
  const ctx = canvas.getContext('2d')
  if (!ctx) return () => {}
  const count = window.innerWidth < 720 ? 420 : 760
  const pts: Particle[] = Array.from({ length: count }, () => ({
    u: Math.random() * Math.PI * 2,
    v: Math.random() * Math.PI * 2,
    sx: (Math.random() - .5) * 6,
    sy: (Math.random() - .5) * 6,
    sz: (Math.random() - .5) * 6,
    c: SPECTRUM[Math.floor(Math.random() * SPECTRUM.length)] ?? '#ffffff',
    r: .6 + Math.random() * 1.2,
  }))
  let w = 0, h = 0, raf = 0
  const t0 = performance.now()
  const resize = () => {
    const dpr = Math.min(2, window.devicePixelRatio || 1)
    w = canvas.clientWidth; h = canvas.clientHeight
    canvas.width = w * dpr; canvas.height = h * dpr
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
  }
  resize()
  window.addEventListener('resize', resize)

  const draw = (now: number) => {
    const t = reduced ? 8 : (now - t0) / 1000
    const a = getAssembly()
    const e = 1 - Math.pow(1 - a, 3)
    const cx = w / 2, cy = h * .4
    const scale = Math.min(w, h) * (w < 720 ? .2 : .17)
    ctx.clearRect(0, 0, w, h)
    ctx.globalCompositeOperation = 'lighter'
    const ry = t * .35, cosY = Math.cos(ry), sinY = Math.sin(ry)
    for (const p of pts) {
      // torus knot-ish light form: a ring that breathes
      const R = 1 + .32 * Math.cos(3 * p.u + t * .6)
      const tx = (R + .38 * Math.cos(p.v)) * Math.cos(p.u)
      const ty = .38 * Math.sin(p.v) + .18 * Math.sin(2 * p.u + t)
      const tz = (R + .38 * Math.cos(p.v)) * Math.sin(p.u)
      const x0 = p.sx + (tx - p.sx) * e, y0 = p.sy + (ty - p.sy) * e, z0 = p.sz + (tz - p.sz) * e
      const x = x0 * cosY - z0 * sinY, z = x0 * sinY + z0 * cosY
      const y = y0 * .92 - z * .22
      const depth = 1 / (1 + (z + 3) * .12)
      ctx.globalAlpha = (.25 + .75 * e) * (.35 + depth * .8)
      ctx.fillStyle = p.c
      ctx.beginPath()
      ctx.arc(cx + x * scale * depth * 1.6, cy + y * scale * depth * 1.6, p.r * depth * 1.4, 0, Math.PI * 2)
      ctx.fill()
    }
    // HUD rings
    ctx.globalCompositeOperation = 'source-over'
    const rr = scale * 1.9 + (1 - e) * 60
    ctx.globalAlpha = Math.min(1, a * 1.4)
    ctx.lineWidth = 1
    ctx.strokeStyle = '#eef3ffaa'
    ctx.setLineDash([3, 5])
    ctx.beginPath(); ctx.arc(cx, cy, rr, t * .4, t * .4 + Math.PI * 1.6); ctx.stroke()
    ctx.setLineDash([])
    ctx.strokeStyle = '#7ff3ff99'
    ctx.beginPath(); ctx.arc(cx, cy, rr + 12, -t * .25, -t * .25 + .9); ctx.stroke()
    for (const [dx, dy] of [[0, -1], [0, 1], [-1, 0], [1, 0]] as const) {
      ctx.beginPath(); ctx.moveTo(cx + dx * (rr + 18), cy + dy * (rr + 18)); ctx.lineTo(cx + dx * (rr + 30), cy + dy * (rr + 30)); ctx.stroke()
    }
    ctx.fillStyle = '#eef3ff'
    ctx.font = '10px ui-monospace, "JetBrains Mono", monospace'
    if (w >= 520) ctx.fillText(`CORE  ${a.toFixed(3)}`, cx + rr + 26, cy - rr * .7)
    ctx.globalAlpha = 1
    if (!reduced) raf = requestAnimationFrame(draw)
  }
  raf = requestAnimationFrame(draw)
  return () => { cancelAnimationFrame(raf); window.removeEventListener('resize', resize) }
}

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

    const stopField = canvas.current ? startField(canvas.current, () => progressRef.current / 100, reduced) : () => {}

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

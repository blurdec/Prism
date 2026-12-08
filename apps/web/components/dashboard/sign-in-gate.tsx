'use client'

import { useEffect, useRef } from 'react'
import { LogIn } from 'lucide-react'
import { PrismMark } from '@/components/shell/prism-mark'
import styles from './dashboard.module.css'

const MODES: [number, number][] = [[3, 5], [2, 7], [4, 6], [1, 4], [5, 7], [3, 8]]

/** Sand on a vibrating plate: particles gather on the still (nodal) lines of a Chladni pattern. */
export function startCymatics(canvas: HTMLCanvasElement, label: HTMLElement | null) {
  const g = canvas.getContext('2d')
  if (!g) return () => {}
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches
  const N = reduced ? 2600 : 4200
  const P = new Float32Array(N * 2)
  for (let i = 0; i < N; i++) {
    const r = Math.sqrt(Math.random()) * .98, t = Math.random() * Math.PI * 2
    P[i * 2] = r * Math.cos(t); P[i * 2 + 1] = r * Math.sin(t)
  }
  let W = 0, D = 1, raf = 0, mi = 0, mt = 0, b = -1, visible = true
  const fz = (x: number, y: number, n: number, m: number) => {
    const u = (x + 1) * Math.PI / 2, v = (y + 1) * Math.PI / 2
    return Math.sin(n * u) * Math.sin(m * v) + b * Math.sin(m * u) * Math.sin(n * v)
  }
  const size = () => {
    const r = canvas.getBoundingClientRect()
    D = Math.min(2, window.devicePixelRatio || 1); W = r.width
    canvas.width = W * D; canvas.height = W * D
  }
  const step = (k: number) => {
    const [n, m] = MODES[mi] ?? [3, 5]
    for (let i = 0; i < N; i++) {
      let x = P[i * 2]!, y = P[i * 2 + 1]!
      const e = Math.abs(fz(x, y, n, m)) * k
      x += (Math.random() - .5) * e; y += (Math.random() - .5) * e
      const d = x * x + y * y
      if (d > .96) { const q = .97 / Math.sqrt(d); x *= q; y *= q }
      P[i * 2] = x; P[i * 2 + 1] = y
    }
  }
  const draw = (fade: number) => {
    if (!W) return
    const h = W * D / 2
    g.globalCompositeOperation = 'destination-out'
    g.fillStyle = `rgba(0,0,0,${fade})`; g.fillRect(0, 0, W * D, W * D)
    g.globalCompositeOperation = 'lighter'
    const s = Math.max(1, D * .9)
    for (let i = 0; i < N; i++) {
      const x = P[i * 2]!, y = P[i * 2 + 1]!, r = Math.hypot(x, y)
      g.fillStyle = r < .42 ? 'rgba(244,247,255,.55)' : x > .2 ? 'rgba(127,243,255,.5)' : y > .25 ? 'rgba(255,123,216,.42)' : 'rgba(180,140,255,.5)'
      g.fillRect(h + x * h - s / 2, h + y * h - s / 2, s, s)
    }
  }
  const setMode = (i: number) => {
    mi = i % MODES.length; b = Math.random() < .5 ? -1 : 1
    const [n, m] = MODES[mi] ?? [3, 5]
    if (label) label.textContent = `MODE ${n}:${m} · RESONANT`
  }
  const loop = (t: number) => {
    raf = 0
    if (!visible) return
    if (!mt) mt = t
    if (t - mt > 4200) { mt = t; setMode(mi + 1); for (let i = 0; i < N * 2; i++) P[i] = P[i]! + (Math.random() - .5) * .06 }
    step(.035); draw(.22)
    raf = requestAnimationFrame(loop)
  }
  const settle = () => { for (let i = 0; i < 90; i++) step(.05); draw(1) }
  const resize = new ResizeObserver(() => { size(); if (reduced) settle() })
  resize.observe(canvas)
  const io = new IntersectionObserver(([e]) => {
    visible = !!e?.isIntersecting
    if (visible && !raf && !reduced) raf = requestAnimationFrame(loop)
  })
  io.observe(canvas)
  setMode(0)
  if (reduced) { size(); settle() } else raf = requestAnimationFrame(loop)
  return () => { visible = false; if (raf) cancelAnimationFrame(raf); resize.disconnect(); io.disconnect() }
}

export function SignInGate({ title, text, buttonLabel, href, kicker }: { title: string; text: string; buttonLabel: string; href?: string | null; kicker: string }) {
  const canvas = useRef<HTMLCanvasElement>(null)
  const mode = useRef<HTMLSpanElement>(null)
  useEffect(() => canvas.current ? startCymatics(canvas.current, mode.current) : undefined, [])

  return (
    <section className={styles.gate} aria-labelledby="sign-in-title">
      <div className={styles.gateReticle} aria-hidden="true">
        <canvas ref={canvas} className={styles.gateField} />
        <span className={styles.gateRing} />
        <span className={styles.gateMark}><PrismMark size={64} /></span>
        <span className={styles.gateMode} ref={mode}>MODE 3:5 · RESONANT</span>
      </div>
      <div className={styles.gateCopy}>
        <p className={styles.gateKicker}>{kicker}</p>
        <h2 id="sign-in-title">{title}</h2>
        <p className="muted">{text}</p>
        {href && <a className="button button-primary min-h-11" href={href}><LogIn size={16} aria-hidden="true" /> {buttonLabel}</a>}
        <p className={styles.gateFoot} aria-hidden="true">AUTH · DISCORD OAUTH2 · SCOPE identify guilds</p>
      </div>
    </section>
  )
}

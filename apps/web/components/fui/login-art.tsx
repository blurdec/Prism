'use client'

import { useEffect, useRef } from 'react'
import { startCymatics } from '@/components/dashboard/sign-in-gate'

/* Left half of the concept's sign-in screen: rotating reticle around a Chladni particle field. */
export function LoginArt() {
  const canvas = useRef<HTMLCanvasElement>(null)
  const mode = useRef<HTMLSpanElement>(null)
  useEffect(() => canvas.current ? startCymatics(canvas.current, mode.current) : undefined, [])
  return (
    <div className="art2" aria-hidden="true">
      <span className="m tl">AUTH // DISCORD OAUTH2</span><span className="m bl">SCOPES identify · guilds</span>
      <div className="reti">
        <svg viewBox="0 0 400 400"><g className="r1" fill="none" stroke="#9fb4ff55"><circle cx="200" cy="200" r="190" strokeDasharray="2 8" /><circle cx="200" cy="200" r="160" stroke="#7ff3ff66" strokeDasharray="140 40 20 40" /></g>
          <g className="r2" fill="none"><circle cx="200" cy="200" r="128" stroke="#b48cff88" strokeDasharray="60 30" /><path d="M200 60v18M200 322v18M60 200h18M322 200h18" stroke="#eef3ff" /></g>
          <g fill="none" stroke="#eef3ffcc"><path d="M118 118h-20v20M282 118h20v20M118 282h-20v-20M282 282h20v-20" /></g></svg>
        <i className="glow" /><canvas ref={canvas} />
        <span className="lb" style={{ left: '74%', top: '16%' }}>CYMATIC FIELD · 4.2 kHz</span>
        <span className="lb" style={{ left: '-6%', top: '78%' }} ref={mode}>MODE 3:5 · RESONANT</span>
      </div>
    </div>
  )
}

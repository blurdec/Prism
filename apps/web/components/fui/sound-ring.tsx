'use client'

import { useEffect, useRef, useState } from 'react'

/* Ported from docs/previews/prism-fui-concept.html (AUDIO RING). */
export function SoundRing({ pauseLabel, playLabel }: { pauseLabel: string; playLabel: string }) {
  const canvas = useRef<HTMLCanvasElement>(null)
  const playingRef = useRef(true)
  const [playing, setPlaying] = useState(true)

  useEffect(() => {
    const ring = canvas.current
    const rx = ring?.getContext('2d')
    if (!ring || !rx) return
    const RM = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    if (RM) { playingRef.current = false; setPlaying(false) }
    let rt = 0, ringOn = false, raf = 0
    const drawRing = () => {
      const d = Math.min(2, devicePixelRatio || 1), W = ring.clientWidth, H = ring.clientHeight
      if (!W) return
      if (ring.width !== Math.round(W * d)) { ring.width = Math.round(W * d); ring.height = Math.round(H * d) }
      rx.setTransform(d, 0, 0, d, 0, 0); rx.clearRect(0, 0, W, H)
      const cx = W / 2, cy = H / 2, R = Math.min(W, H) * .28
      if (playingRef.current) rt += .016
      const glow = rx.createRadialGradient(cx, cy, 0, cx, cy, R * 1.6); glow.addColorStop(0, '#8c9bff33'); glow.addColorStop(1, '#8c9bff00'); rx.fillStyle = glow; rx.fillRect(0, 0, W, H)
      rx.lineWidth = 1
      for (const [k, c, da] of [[1.5, '#9fb4ff22', [2, 6]], [1.32, '#9fb4ff30', []], [.62, '#b48cff55', [3, 5]], [.42, '#7ff3ff44', []]] as [number, string, number[]][]) {
        rx.setLineDash(da); rx.strokeStyle = c; rx.beginPath(); rx.arc(cx, cy, R * k, 0, 7); rx.stroke()
      }
      rx.setLineDash([]); rx.globalCompositeOperation = 'lighter'
      for (let i = 0; i < 180; i++) {
        const a = i / 180 * Math.PI * 2 - Math.PI / 2, v = .3 + .7 * Math.abs(Math.sin(i * .21 + rt * 2.1) * Math.cos(i * .07 - rt * 1.3)) * (.6 + .4 * Math.sin(rt * 3 + i * .5)), L = R * .45 * v, h = i / 180
        rx.strokeStyle = h < .25 ? '#7ff3ff' : h < .5 ? '#8c9bff' : h < .75 ? '#b48cff' : '#ff7bd8'; rx.globalAlpha = .45 + .55 * v; rx.lineWidth = 2
        rx.beginPath(); rx.moveTo(cx + Math.cos(a) * R, cy + Math.sin(a) * R); rx.lineTo(cx + Math.cos(a) * (R + L), cy + Math.sin(a) * (R + L)); rx.stroke()
      }
      rx.globalCompositeOperation = 'source-over'; rx.globalAlpha = 1
      for (let i = 0; i < 72; i++) {
        const a = i / 72 * Math.PI * 2 + rt * .2, r1 = R * 1.32, r2 = r1 + (i % 6 ? 4 : 10)
        rx.strokeStyle = i % 6 ? '#9fb4ff55' : '#eef3ff'; rx.beginPath(); rx.moveTo(cx + Math.cos(a) * r1, cy + Math.sin(a) * r1); rx.lineTo(cx + Math.cos(a) * r2, cy + Math.sin(a) * r2); rx.stroke()
      }
      rx.strokeStyle = '#ffd76a'; rx.lineWidth = 2; rx.beginPath(); rx.arc(cx, cy, R * 1.42, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * .38); rx.stroke()
      rx.fillStyle = '#929dbb'; rx.font = '11px "JetBrains Mono Variable", monospace'; rx.textAlign = 'center'; rx.fillText('BPM 112 · KEY F#m', cx, cy + R * 1.68)
    }
    const loop = () => { if (ringOn) drawRing(); if (!RM) raf = requestAnimationFrame(loop) }
    const io = new IntersectionObserver(es => { ringOn = !!es[0]?.isIntersecting; if (RM) drawRing() })
    io.observe(ring)
    const ro = new ResizeObserver(() => drawRing()); ro.observe(ring)
    raf = requestAnimationFrame(loop)
    return () => { cancelAnimationFrame(raf); io.disconnect(); ro.disconnect() }
  }, [])

  return (
    <div className="viz">
      <canvas id="ring" ref={canvas} aria-hidden="true" />
      <button className="play" type="button" aria-label={playing ? pauseLabel : playLabel}
        onClick={() => { playingRef.current = !playingRef.current; setPlaying(playingRef.current) }}>
        {playing
          ? <svg viewBox="0 0 24 24" fill="currentColor"><rect x="6" y="5" width="4" height="14" /><rect x="14" y="5" width="4" height="14" /></svg>
          : <svg viewBox="0 0 24 24" fill="currentColor"><path d="M7 4l13 8-13 8z" /></svg>}
      </button>
    </div>
  )
}

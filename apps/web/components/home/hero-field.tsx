'use client'

import { useEffect, useRef } from 'react'
import { startLightField } from '@/components/shell/light-field'

/** Home hero light-form. Pauses when off screen or when the tab is hidden. */
export function HeroField() {
  const canvas = useRef<HTMLCanvasElement>(null)

  useEffect(() => {
    const el = canvas.current
    if (!el) return
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    const started = performance.now()
    const field = startLightField(el, {
      getAssembly: () => reduced ? 1 : Math.min(1, (performance.now() - started) / 1600),
      reduced,
      centerY: .5,
      size: .2,
      targets: true,
    })
    let onScreen = true
    const sync = () => field.setActive(onScreen && !document.hidden)
    const observer = new IntersectionObserver(([entry]) => { onScreen = !!entry?.isIntersecting; sync() })
    observer.observe(el)
    document.addEventListener('visibilitychange', sync)
    return () => { observer.disconnect(); document.removeEventListener('visibilitychange', sync); field.stop() }
  }, [])

  return <canvas ref={canvas} className="home-hero-field" aria-hidden="true" />
}

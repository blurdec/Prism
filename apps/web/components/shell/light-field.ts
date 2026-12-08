/** Particle light-form + HUD on a 2D canvas (no WebGL). Shared by the boot splash and the home hero. */

const SPECTRUM = ['#7ff3ff', '#9fb4ff', '#c79bff', '#ff7bd8', '#ffffff']

type Particle = { u: number; v: number; sx: number; sy: number; sz: number; c: string; r: number }
type Target = { i: number; born: number; red: boolean }

export type LightFieldOptions = {
  /** 0 = scattered, 1 = fully formed */
  getAssembly: () => number
  reduced: boolean
  /** vertical centre as a fraction of the canvas height */
  centerY?: number
  /** form radius as a fraction of min(width, height) */
  size?: number
  /** draw tracking squares with coordinates */
  targets?: boolean
}

export function startLightField(canvas: HTMLCanvasElement, options: LightFieldOptions) {
  const ctx = canvas.getContext('2d')
  if (!ctx) return { stop() {}, setActive() {} }
  const { getAssembly, reduced, centerY = .4, size, targets = false } = options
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
  const tracked: Target[] = Array.from({ length: 6 }, (_, k) => ({ i: -1, born: 0, red: k % 4 === 1 }))
  let w = 0, h = 0, raf = 0, active = true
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
    raf = 0
    const t = reduced ? 8 : (now - t0) / 1000
    const a = getAssembly()
    const e = 1 - Math.pow(1 - a, 3)
    const cx = w / 2, cy = h * centerY
    const scale = Math.min(w, h) * (size ?? (w < 720 ? .2 : .17))
    ctx.clearRect(0, 0, w, h)
    ctx.globalCompositeOperation = 'lighter'
    const ry = t * .35, cosY = Math.cos(ry), sinY = Math.sin(ry)
    const screen: [number, number, number][] = []
    for (const p of pts) {
      const R = 1 + .32 * Math.cos(3 * p.u + t * .6)
      const tx = (R + .38 * Math.cos(p.v)) * Math.cos(p.u)
      const ty = .38 * Math.sin(p.v) + .18 * Math.sin(2 * p.u + t)
      const tz = (R + .38 * Math.cos(p.v)) * Math.sin(p.u)
      const x0 = p.sx + (tx - p.sx) * e, y0 = p.sy + (ty - p.sy) * e, z0 = p.sz + (tz - p.sz) * e
      const x = x0 * cosY - z0 * sinY, z = x0 * sinY + z0 * cosY
      const y = y0 * .86 - z * .5
      const depth = 1 / (1 + (z + 3) * .12)
      const px = cx + x * scale * depth * 1.6, py = cy + y * scale * depth * 1.6
      if (targets) screen.push([px, py, z])
      ctx.globalAlpha = (.25 + .75 * e) * (.35 + depth * .8)
      ctx.fillStyle = p.c
      ctx.beginPath()
      ctx.arc(px, py, p.r * depth * 1.4, 0, Math.PI * 2)
      ctx.fill()
    }

    ctx.globalCompositeOperation = 'source-over'
    const rr = scale * 1.85 + (1 - e) * 60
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
    if (w >= 520 && cx + rr + 120 < w) ctx.fillText(`CORE  ${a.toFixed(3)}`, cx + rr + 26, cy - rr * .7)

    if (targets && screen.length) {
      const pairs: [number, number][] = []
      const labels: [number, number][] = []
      tracked.slice(0, w < 520 ? 3 : tracked.length).forEach((g, k) => {
        if (g.i < 0 || now - g.born > 2600 + k * 230) { g.i = Math.floor(Math.random() * screen.length); g.born = now }
        const s = screen[g.i]
        if (!s || s[2] > .6) { g.i = -1; return }
        const age = Math.min(1, (now - g.born) / 500)
        const sz = (g.red ? 14 : 18 + ((k * 37) % 30)) * (1 + (1 - age) * 1.8)
        ctx.globalAlpha = .3 + .7 * age
        ctx.strokeStyle = g.red ? '#ff4d6d' : '#ffffffcc'
        ctx.strokeRect(s[0] - sz / 2, s[1] - sz / 2, sz, sz)
        if (!g.red) { ctx.fillStyle = '#7ff3ff'; ctx.fillRect(s[0] - 1.5, s[1] - 1.5, 3, 3) }
        ctx.fillStyle = '#eef3ff'
        const lx = s[0] + sz / 2 + 6, ly = s[1] - sz / 2 + 8
        if (w >= 420 && !labels.some(([ax, ay]) => Math.abs(ax - lx) < 104 && Math.abs(ay - ly) < 16)) {
          labels.push([lx, ly])
          ctx.fillText(`x: ${Math.round(s[0])}  y: ${Math.round(s[1])}`, lx, ly)
        }
        pairs.push([s[0], s[1]])
      })
      ctx.globalAlpha = .45; ctx.strokeStyle = '#eef3ff'; ctx.setLineDash([2, 4])
      for (let k = 0; k + 1 < pairs.length; k += 2) {
        const [ax, ay] = pairs[k]!, [bx, by] = pairs[k + 1]!
        ctx.beginPath(); ctx.moveTo(ax, ay); ctx.quadraticCurveTo((ax + bx) / 2 + 40, (ay + by) / 2 - 50, bx, by); ctx.stroke()
      }
      ctx.setLineDash([])
    }
    ctx.globalAlpha = 1
    if (!reduced && active) raf = requestAnimationFrame(draw)
  }
  raf = requestAnimationFrame(draw)
  return {
    stop() { active = false; if (raf) cancelAnimationFrame(raf); window.removeEventListener('resize', resize) },
    setActive(on: boolean) {
      if (on === active) return
      active = on
      if (on && !raf && !reduced) raf = requestAnimationFrame(draw)
    },
  }
}

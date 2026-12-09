'use client'

import { useEffect, useRef } from 'react'
import Link from '@/components/i18n/link'

/* Ported from docs/previews/prism-fui-concept.html (HERO LIGHT-FORM). Keep the two in step. */

const ease = (k: number) => k < .5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2
const BOOT_SEEN = 'prism-boot-seen'

function formPos(s: number, t0: number, j: number, k: number, time: number): [number, number, number, number] {
  const t = (t0 + time * 0.025 * (0.5 + k)) % 1, th = s * 6.2832, e = ((s * 7.31) % 1 - 0.5) * 1.25
  const petal = Math.pow(Math.abs(Math.cos(th * 3.0 + time * 0.05)), 0.55), len = 1.9 * (0.3 + 0.7 * petal) * t, a = th + t * 1.5 + time * 0.08
  let x = Math.cos(e) * Math.cos(a) * len, y = Math.sin(e) * len + t * t * 0.55 * Math.sin(th * 2.0 + time * 0.3), z = Math.cos(e) * Math.sin(a) * len
  x += 0.06 * Math.sin(t * 12 + th * 5 + time * 1.3) * t + (j - 0.5) * 0.09 * t
  y += 0.06 * Math.cos(t * 10 + th * 3 - time) * t + (k - 0.5) * 0.09 * t
  z += 0.06 * Math.sin(t * 9 + time * 0.8) * t
  return [x, y, z, t]
}

const VS = `attribute vec4 aSeed;uniform float uTime,uAsm,uPix;varying vec3 vCol;varying float vA;
vec3 pal(float h){h=fract(h);vec3 c1=vec3(.5,.95,1.),c2=vec3(.55,.6,1.),c3=vec3(.72,.55,1.),c4=vec3(1.,.48,.85);
 return h<.25?mix(c1,c2,h*4.):h<.5?mix(c2,c3,(h-.25)*4.):h<.75?mix(c3,c4,(h-.5)*4.):mix(c4,c1,(h-.75)*4.);}
void main(){float s=aSeed.x,j=aSeed.z,k=aSeed.w;float t=fract(aSeed.y+uTime*.025*(.5+k));
 float th=s*6.2832,e=(fract(s*7.31)-.5)*1.25;float petal=pow(abs(cos(th*3.+uTime*.05)),.55);float len=1.9*(.3+.7*petal)*t;
 float a=th+t*1.5+uTime*.08;vec3 p=vec3(cos(e)*cos(a)*len,sin(e)*len+t*t*.55*sin(th*2.+uTime*.3),cos(e)*sin(a)*len);
 p+=vec3(.06*sin(t*12.+th*5.+uTime*1.3)*t+(j-.5)*.09*t,.06*cos(t*10.+th*3.-uTime)*t+(k-.5)*.09*t,.06*sin(t*9.+uTime*.8)*t);
 vec3 sc=normalize(vec3(j-.5,k-.5,fract(s*13.7+j)-.5)+.0001)*(4.+fract(s*91.3+k)*5.);
 float w=smoothstep(0.,1.,clamp(uAsm*1.6-fract(s*3.7+k)*.6,0.,1.));p=mix(sc,p,w);
 vec4 mv=modelViewMatrix*vec4(p,1.);gl_Position=projectionMatrix*mv;
 gl_PointSize=uPix*(1.4+2.4*(1.-t)*(1.-t)+step(.985,k)*3.)*(4.2/-mv.z);
 vCol=mix(pal(th/6.2832*2.+t*.55+uTime*.02),vec3(1.),smoothstep(.22,0.,t)*.85);
 vA=(pow(1.-t,1.3)*.8+.05)*(.25+.75*w)*smoothstep(0.,.03,t);}`
const FS = `varying vec3 vCol;varying float vA;void main(){float d=length(gl_PointCoord-.5);float a=smoothstep(.5,0.,d);gl_FragColor=vec4(vCol*a*vA,1.);}`

export type HeroText = {
  kicker: string; title: string; titleAccent: string; lead: string; add: string; dashboard: string; skip: string
  quick: { music: string; alerts: string; cards: string }; scroll: string
}

const LOG: [string, string, string][] = [['LINK', 'discord.gateway', 'OK'], ['LOAD', 'slash.registry', 'OK'], ['SYNC', 'music.node', 'OK'], ['READ', 'live.alerts · 3 platforms', 'OK'], ['MOUNT', 'card.ledger', 'OK'], ['REFRACT', 'spectral.core', 'LOCK']]

export function FuiHero({ text }: { text: HeroText }) {
  const heroRef = useRef<HTMLElement>(null)
  const glRef = useRef<HTMLCanvasElement>(null)
  const hudRef = useRef<HTMLCanvasElement>(null)
  const skipRef = useRef<HTMLButtonElement>(null)

  useEffect(() => {
    const hero = heroRef.current, gl = glRef.current, hud = hudRef.current
    const root = document.getElementById('fui-root')
    if (!hero || !gl || !hud || !root) return
    const hx = hud.getContext('2d')
    if (!hx) return
    const $ = <T extends Element>(s: string) => hero.querySelector<T>(s)
    const RM = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    let disposed = false, raf = 0
    let ok = false
    /* eslint-disable @typescript-eslint/no-explicit-any -- three.js objects created after the dynamic import */
    let R: any, S: any, Cam: any, grp: any, mat: any, comp: any, ringMat: any, v3: any
    /* eslint-enable @typescript-eslint/no-explicit-any */
    let W = 0, H = 0, wide = true
    const N = innerWidth < 700 ? 26000 : 52000

    const size = () => {
      const w = hero.clientWidth, h = hero.clientHeight
      if (!w || !h) return
      W = w; H = h; wide = W > 1000
      const d = Math.min(1.5, devicePixelRatio || 1)
      hud.width = Math.round(W * d); hud.height = Math.round(H * d); hx.setTransform(d, 0, 0, d, 0, 0)
      if (ok) {
        R.setPixelRatio(d); R.setSize(W, H, false); comp.setPixelRatio(d); comp.setSize(W, H)
        Cam.aspect = W / H; Cam.fov = W / H < .8 ? 52 : 38; Cam.updateProjectionMatrix()
        mat.uniforms.uPix.value = d * Math.max(.7, H / 900)
      }
    }

    const TG = Array.from({ length: 9 }, (_, i) => ({ seed: null as number[] | null, born: 0, red: i % 4 === 1 }))
    const pickSeed = () => [Math.floor(Math.random() * 220) / 220, .2 + Math.random() * .5, Math.random(), Math.random()]
    const project = (p: number[]): [number, number] => {
      if (!ok) return [W * .64 + p[0]! * 120, H * .46 - p[1]! * 120]
      v3.set(p[0], p[1], p[2]).applyMatrix4(grp.matrixWorld).project(Cam)
      return [(v3.x * .5 + .5) * W, (-v3.y * .5 + .5) * H]
    }

    // The intro plays once per browser session; later visits land on the finished hero.
    let asm = 0, bootStart = 0, booting = false, snap = false
    const bootT = RM ? 600 : 3800, pos = { x: 0, y: 0, s: .82 }, t0 = performance.now()
    const blog = $<HTMLUListElement>('.blog'), bpct = $<HTMLElement>('[data-b=pct]'), bbar = $<HTMLElement>('[data-b=bar]'), bref = $<HTMLElement>('[data-b=ref]'), bstat = $<HTMLElement>('[data-b=stat]')
    const startBoot = () => {
      booting = true; root.classList.add('booting'); document.documentElement.classList.add('fui-booting')
      bootStart = performance.now(); asm = 0; TG.forEach(t => { t.seed = null })
    }
    const finishBoot = () => {
      booting = false; asm = 1; root.classList.remove('booting'); document.documentElement.classList.remove('fui-booting')
      try { sessionStorage.setItem(BOOT_SEEN, '1') } catch {}
    }
    const skip = () => { bootStart = performance.now() - bootT }
    const skipButton = skipRef.current
    skipButton?.addEventListener('click', skip)

    let mx = 0, my = 0
    const coord = $<HTMLElement>('[data-b=coord]')
    const onMove = (e: PointerEvent) => {
      mx = e.clientX / W - .5; my = e.clientY / H - .5
      if (coord) coord.textContent = `x: ${String(Math.round(e.clientX)).padStart(4, '0')} y: ${String(Math.round(e.clientY)).padStart(4, '0')}`
    }
    hero.addEventListener('pointermove', onMove)
    let visible = true
    const io = new IntersectionObserver(es => { visible = !!es[0]?.isIntersecting })
    io.observe(hero)

    const hudDraw = (time: number, now: number) => {
      hx.clearRect(0, 0, W, H)
      const show = booting ? Math.min(1, asm * 1.4) : 1
      if (show <= 0) return
      const c = project([0, 0, 0]); hx.globalAlpha = show; hx.lineWidth = 1; hx.font = '10px "JetBrains Mono Variable", monospace'
      const rr = (wide ? 46 : 34) + (booting ? (1 - asm) * 60 : 0)
      hx.strokeStyle = '#eef3ffaa'; hx.setLineDash([3, 5]); hx.beginPath(); hx.arc(c[0], c[1], rr, time * .4, time * .4 + Math.PI * 1.6); hx.stroke(); hx.setLineDash([])
      hx.strokeStyle = '#7ff3ff99'; hx.beginPath(); hx.arc(c[0], c[1], rr + 12, -time * .25, -time * .25 + .9); hx.stroke()
      for (const [a, b] of [[0, -1], [0, 1], [-1, 0], [1, 0]] as const) { hx.beginPath(); hx.moveTo(c[0] + a * (rr + 18), c[1] + b * (rr + 18)); hx.lineTo(c[0] + a * (rr + 30), c[1] + b * (rr + 30)); hx.stroke() }
      hx.fillStyle = '#eef3ff'; hx.fillText('CORE  ' + (booting ? asm : .998).toFixed(3), c[0] + rr + 30, c[1] - rr - 8)
      const pts: [number, number][] = [], labs: [number, number][] = [], n = wide ? TG.length : 5
      for (let i = 0; i < n; i++) {
        const g = TG[i]!
        if (!g.seed || now - g.born > 2600 + i * 230) { g.seed = pickSeed(); g.born = now }
        const p = formPos(g.seed[0]!, g.seed[1]!, g.seed[2]!, g.seed[3]!, time)
        if (p[3] > .8 || p[3] < .1) { g.seed = null; continue }
        const s = project(p), age = Math.min(1, (now - g.born) / 500), sz = (g.red ? 16 : 20 + ((i * 37) % 36)) * (1 + (1 - ease(age)) * 2.2)
        pts.push(s); hx.globalAlpha = show * (.3 + .7 * age); hx.strokeStyle = g.red ? '#ff4d6d' : '#ffffffcc'; hx.strokeRect(s[0] - sz / 2, s[1] - sz / 2, sz, sz)
        if (!g.red) { hx.fillStyle = '#7ff3ff'; hx.fillRect(s[0] - 1.5, s[1] - 1.5, 3, 3) }
        const lx = s[0] + sz / 2 + 6, ly = s[1] - sz / 2 + 8
        if (!labs.some(([ax, ay]) => Math.abs(ax - lx) < 104 && Math.abs(ay - ly) < 16)) { labs.push([lx, ly]); hx.fillStyle = '#eef3ff'; hx.fillText(`x: ${Math.round(s[0])}  y: ${Math.round(s[1])}`, lx, ly) }
      }
      hx.globalAlpha = show * .5; hx.strokeStyle = '#eef3ff'; hx.setLineDash([2, 4])
      for (let i = 0; i + 1 < pts.length; i += 2) { const a = pts[i]!, b = pts[i + 1]!; hx.beginPath(); hx.moveTo(a[0], a[1]); hx.quadraticCurveTo((a[0] + b[0]) / 2 + 40, (a[1] + b[1]) / 2 - 50, b[0], b[1]); hx.stroke() }
      hx.setLineDash([]); hx.globalAlpha = 1
    }

    const frame = (now: number) => {
      raf = requestAnimationFrame(frame)
      if ((!visible && !booting) || !W) return
      const time = RM ? 12 : (now - t0) / 1000
      if (booting) {
        const k = Math.min(1, (now - bootStart) / bootT); asm = ease(Math.min(1, k / .8))
        const pc = Math.round(k * 100)
        if (bpct) bpct.textContent = String(pc).padStart(3, '0') + '%'
        if (bbar) bbar.style.width = pc + '%'
        if (bref) bref.textContent = (asm * 1.618).toFixed(3)
        if (bstat) bstat.textContent = k < .35 ? 'CALIBRATING LIGHT' : k < .75 ? 'SPLITTING SPECTRUM' : 'LOCKING TARGETS'
        if (blog) [...blog.children].forEach((li, i) => li.classList.toggle('in', k > i / LOG.length * .85))
        if (k >= 1) finishBoot()
      }
      const tx = booting ? 0 : (wide ? 1.25 : 0), ty = booting ? .1 : (wide ? .12 : .95), ts = booting ? .9 : (wide ? 1.22 : .66), f = RM || snap ? 1 : .035
      snap = false
      pos.x += (tx - pos.x) * f; pos.y += (ty - pos.y) * f; pos.s += (ts - pos.s) * f
      if (ok) {
        mat.uniforms.uTime.value = time; mat.uniforms.uAsm.value = booting ? asm : 1; ringMat.opacity = (booting ? asm : 1) * .38
        grp.position.set(pos.x, pos.y, 0); grp.scale.setScalar(pos.s); grp.rotation.y = time * .05 + mx * .35; grp.rotation.x = -.12 + my * .15; grp.updateMatrixWorld(); comp.render()
      }
      hudDraw(time, now)
    }

    const ro = new ResizeObserver(size)
    let seen = false
    try { seen = sessionStorage.getItem(BOOT_SEEN) === '1' } catch {}
    if (seen) { asm = 1; snap = true; root.classList.add('boot-seen'); finishBoot()
      // Drop the no-transition class once the finished state has painted, so nav and hover transitions work again.
      requestAnimationFrame(() => requestAnimationFrame(() => { if (!disposed) root.classList.remove('boot-seen') })) } else startBoot()

    ;(async () => {
      try {
        const THREE = await import('three')
        const { EffectComposer } = await import('three/examples/jsm/postprocessing/EffectComposer.js')
        const { RenderPass } = await import('three/examples/jsm/postprocessing/RenderPass.js')
        const { UnrealBloomPass } = await import('three/examples/jsm/postprocessing/UnrealBloomPass.js')
        if (disposed) return
        R = new THREE.WebGLRenderer({ canvas: gl, antialias: false, alpha: true, powerPreference: 'high-performance' }); R.setClearColor(0x000000, 0)
        S = new THREE.Scene(); Cam = new THREE.PerspectiveCamera(38, 1, .1, 100); Cam.position.set(0, .55, 6.2); Cam.lookAt(0, 0, 0)
        grp = new THREE.Group(); S.add(grp)
        const g = new THREE.BufferGeometry(), seed = new Float32Array(N * 4)
        for (let i = 0; i < N; i++) { seed[i * 4] = Math.floor(Math.random() * 220) / 220 + Math.random() * .0012; seed[i * 4 + 1] = Math.random(); seed[i * 4 + 2] = Math.random(); seed[i * 4 + 3] = Math.random() }
        g.setAttribute('aSeed', new THREE.BufferAttribute(seed, 4)); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(N * 3), 3))
        mat = new THREE.ShaderMaterial({ vertexShader: VS, fragmentShader: FS, uniforms: { uTime: { value: 0 }, uAsm: { value: 0 }, uPix: { value: 1 } }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending })
        const pts = new THREE.Points(g, mat); pts.frustumCulled = false; grp.add(pts)
        const M2 = 4200, rg = new THREE.BufferGeometry(), rp = new Float32Array(M2 * 3)
        for (let i = 0; i < M2; i++) { const a = Math.random() * 6.2832, r = 1.9 + Math.pow(Math.random(), 2) * .7; rp[i * 3] = Math.cos(a) * r; rp[i * 3 + 1] = (Math.random() - .5) * .04; rp[i * 3 + 2] = Math.sin(a) * r }
        rg.setAttribute('position', new THREE.BufferAttribute(rp, 3))
        ringMat = new THREE.PointsMaterial({ size: .012, color: 0x9fdfff, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false })
        const rgP = new THREE.Points(rg, ringMat); rgP.rotation.x = .42; rgP.rotation.z = -.08; grp.add(rgP)
        comp = new EffectComposer(R); comp.addPass(new RenderPass(S, Cam)); comp.addPass(new UnrealBloomPass(new THREE.Vector2(256, 256), 1.0, .7, .05))
        v3 = new THREE.Vector3()
        ok = true
      } catch {
        ok = false
        gl.style.background = 'radial-gradient(circle at 64% 46%,#fff 0,#b9c8ff 3%,#8c9bff55 12%,#b48cff22 26%,transparent 46%)'
      }
      if (disposed) return
      ro.observe(hero); size()
      raf = requestAnimationFrame(frame)
    })()

    return () => {
      disposed = true
      cancelAnimationFrame(raf); ro.disconnect(); io.disconnect()
      hero.removeEventListener('pointermove', onMove)
      skipButton?.removeEventListener('click', skip)
      root.classList.remove('booting', 'boot-seen'); document.documentElement.classList.remove('fui-booting')
      if (ok) { R.dispose(); comp.dispose?.() }
    }
  }, [])

  return (
    <header className="hero" id="top" ref={heroRef}>
      <canvas id="gl" ref={glRef} aria-hidden="true" />
      <canvas id="hud" ref={hudRef} aria-hidden="true" />
      <div className="neb" /><div className="scan" /><div className="vig" />
      <div className="boot">
        <i className="cn a" /><i className="cn b" /><i className="cn c" /><i className="cn d" />
        <div className="bt m"><span>PX/DATA SOURCE · PRISM.CORE</span><span>EVOL# 0003 · SPECTRAL BLOOM</span></div>
        <ul className="blog m">{LOG.map(([a, b, c]) => <li key={b}>{a.padEnd(8, ' ')}{b} <em>{c}</em></li>)}</ul>
        <div className="bc" role="status"><svg className="wm" role="img" aria-label="Prism"><use href="#i-wm" /></svg><span className="wm-s">COMMUNITY SYSTEM</span>
          <div className="brow m"><span data-b="stat">CALIBRATING LIGHT</span><span data-b="pct">000%</span></div>
          <div className="bar"><i data-b="bar" /></div>
          <div className="brow m"><span>REFRACTION</span><span data-b="ref">0.000</span></div></div>
        <button className="btn skip" type="button" ref={skipRef}>{text.skip}</button>
      </div>
      <div className="hl m" aria-hidden="true"><span><b>PX/DATA</b>SOURCE 808 · PRISM.CORE</span><span>SPECTRAL BLOOM · 06 MODULES</span><span>TRACKING 09 · LOCK 0.998</span></div>
      <div className="hcopy"><div className="wrap"><div className="in">
        <p className="kick m"><i />{text.kicker}</p>
        <h1>{text.title} <span>{text.titleAccent}</span></h1>
        <p>{text.lead}</p>
        <div className="acts"><Link className="btn pri" href="/invite"><svg><use href="#i-add" /></svg>{text.add}</Link><Link className="btn" href="/dashboard">{text.dashboard}</Link></div>
      </div></div></div>
      <div className="hr">
        <Link href="/features/music"><svg viewBox="0 0 24 24" fill="none" strokeWidth="1.4"><circle cx="12" cy="12" r="9" /><path d="M8 14v-4M12 16V8M16 13v-2" /></svg>{text.quick.music}</Link>
        <Link href="/features"><svg viewBox="0 0 24 24" fill="none" strokeWidth="1.4"><circle cx="12" cy="12" r="2.5" /><path d="M6.5 6.5a8 8 0 000 11M17.5 6.5a8 8 0 010 11" /></svg>{text.quick.alerts}</Link>
        <Link href="/cards"><svg viewBox="0 0 24 24" fill="none" strokeWidth="1.4"><rect x="6" y="4" width="12" height="16" rx="1" /><path d="M12 9l2 3-2 3-2-3z" /></svg>{text.quick.cards}</Link>
      </div>
      <div className="hb wrap m" aria-hidden="true"><span><i className="mouse" />{text.scroll}</span><span data-b="coord">x: 0000 y: 0000</span><span>PRISM.CORE · LIVE</span></div>
    </header>
  )
}

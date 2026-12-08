// Opens every dashboard view at desktop and phone width and reports problems.
// node scripts/local/walk-dashboard.mjs <cookie-file> <out-dir> [view ...]
// Needs the app on BASE_URL (default http://localhost:3000) with the fake Discord (see scripts/local/README.md).
import { readFileSync, mkdirSync, writeFileSync } from 'node:fs'
import { createRequire } from 'node:module'
const { chromium } = createRequire(import.meta.url)('playwright')

const [cookieFile, out, ...only] = process.argv.slice(2)
const base = process.env.BASE_URL || 'http://localhost:3000'
const guildId = process.env.GUILD_ID || '1500000000000000001'
const page = readFileSync(new URL('../../app/(server)/dashboard/[guildId]/page.tsx', import.meta.url), 'utf8')
const groups = page.slice(page.indexOf('const groups = ['), page.indexOf('] as const'))
const views = [...groups.matchAll(/\{ id: '([a-z-]+)', label: '([^']+)'/g)].map(m => ({ id: m[1], label: m[2] }))
  .filter(view => !only.length || only.includes(view.id))
const [name, value] = readFileSync(cookieFile, 'utf8').trim().split(/=(.*)/s)
mkdirSync(out, { recursive: true })

const browser = await chromium.launch()
const report = []
for (const viewport of [{ name: 'desktop', width: 1440, height: 900 }, { name: 'mobile', width: 390, height: 844 }]) {
  const context = await browser.newContext({ viewport, deviceScaleFactor: 1 })
  await context.addCookies([{ name, value, url: base }])
  for (const view of views) {
    const tab = await context.newPage()
    const problems = []
    tab.on('console', msg => { if (msg.type() === 'error') problems.push('console: ' + msg.text().slice(0, 300)) })
    tab.on('pageerror', error => problems.push('pageerror: ' + String(error).slice(0, 300)))
    tab.on('response', response => {
      const url = new URL(response.url())
      if (url.origin === new URL(base).origin && response.status() >= 400) problems.push(`http ${response.status()} ${response.request().method()} ${url.pathname}${url.search}`)
    })
    const started = Date.now()
    const response = await tab.goto(`${base}/dashboard/${guildId}?view=${view.id}`, { waitUntil: 'networkidle', timeout: 45_000 }).catch(error => { problems.push('goto: ' + error.message); return null })
    await tab.waitForTimeout(400)
    const facts = await tab.evaluate(() => {
      const doc = document.documentElement
      const text = document.body.innerText
      const errorLines = text.split('\n').map(line => line.trim()).filter(line => /could not|couldn.t|failed|try again|error|unavailable|not configured|isn.t set|missing|ไม่สำเร็จ|ล้มเหลว/i.test(line)).slice(0, 12)
      const wide = [...document.querySelectorAll('body *')].filter(el => { const r = el.getBoundingClientRect(); return r.right > window.innerWidth + 1 && r.width > 0 && getComputedStyle(el).position !== 'fixed' })
        .slice(0, 5).map(el => `${el.tagName.toLowerCase()}.${String(el.className).slice(0, 60)} right=${Math.round(el.getBoundingClientRect().right)}`)
      return { overflow: doc.scrollWidth > window.innerWidth + 1, scrollWidth: doc.scrollWidth, errorLines, wide,
        h1: document.querySelector('main h1, main h2')?.textContent?.trim() ?? null }
    })
    await tab.screenshot({ path: `${out}/${viewport.name}-${view.id}.png`, fullPage: true })
    report.push({ viewport: viewport.name, view: view.id, label: view.label, status: response?.status() ?? 0, ms: Date.now() - started, ...facts, problems })
    await tab.close()
  }
  await context.close()
}
await browser.close()
writeFileSync(`${out}/report.json`, JSON.stringify(report, null, 2))
for (const row of report) {
  const flags = [row.status !== 200 && `status ${row.status}`, row.overflow && `overflow ${row.scrollWidth}px`, ...row.problems].filter(Boolean)
  console.log(`${row.viewport.padEnd(7)} ${row.view.padEnd(18)} ${flags.length ? '✗ ' + flags.join(' | ') : '✓'}${row.errorLines.length ? '  text: ' + row.errorLines.join(' / ').slice(0, 220) : ''}`)
}

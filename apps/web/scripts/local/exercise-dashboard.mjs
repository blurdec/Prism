// Fills and submits the forms on each dashboard view, then reports every API call and message the page shows.
// node scripts/local/exercise-dashboard.mjs <cookie-file> <out-dir> [view ...]
// Runs against the local app + fake Discord (scripts/local/README.md). It clicks real Save/Publish buttons,
// so never point BASE_URL at Production.
import { readFileSync, mkdirSync, writeFileSync } from 'node:fs'
import { createRequire } from 'node:module'
const { chromium } = createRequire(import.meta.url)('playwright')

const [cookieFile, out, ...only] = process.argv.slice(2)
const base = process.env.BASE_URL || 'http://localhost:3000'
if (!/^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(base)) throw new Error('This script submits forms. Use it only against a local app.')
const guildId = process.env.GUILD_ID || '1500000000000000001'
const memberId = process.env.MEMBER_ID || '1500000000000000012'
const page = readFileSync(new URL('../../app/(server)/dashboard/[guildId]/page.tsx', import.meta.url), 'utf8')
const groups = page.slice(page.indexOf('const groups = ['), page.indexOf('] as const'))
const views = [...groups.matchAll(/\{ id: '([a-z-]+)', label: '([^']+)'/g)].map(m => m[1]).filter(view => !only.length || only.includes(view))
const [name, value] = readFileSync(cookieFile, 'utf8').trim().split(/=(.*)/s)
mkdirSync(out, { recursive: true })

const submit = /^(save|publish|post poll|create event|start giveaway|schedule|send to discord|apply|record warning|review and apply|add to queue|add reaction role|enable tracking|create summary|refresh)/i
const enable = /^(enable|turn on|use |let |members earn|give roles|punish|score new|award|announce|allow|save a transcript)/i

const browser = await chromium.launch()
const context = await browser.newContext({ viewport: { width: 1440, height: 900 } })
await context.addCookies([{ name, value, url: base }])
const results = []
for (const view of views) {
  const tab = await context.newPage()
  const calls = []
  const errors = []
  tab.on('dialog', dialog => dialog.accept())
  tab.on('pageerror', error => errors.push(String(error).slice(0, 200)))
  tab.on('console', msg => { if (msg.type() === 'error' && !/ERR_TUNNEL|Failed to load resource/.test(msg.text())) errors.push(msg.text().slice(0, 200)) })
  tab.on('response', async response => {
    const url = new URL(response.url())
    if (!url.pathname.startsWith('/api/') || response.request().method() === 'GET' && response.status() < 400) return
    let body = ''
    try { body = (await response.text()).slice(0, 220) } catch {}
    calls.push(`${response.request().method()} ${url.pathname} → ${response.status()} ${response.status() >= 400 ? body : ''}`.trim())
  })
  await tab.goto(`${base}/dashboard/${guildId}?view=${view}`, { waitUntil: 'networkidle', timeout: 45_000 })
  const main = tab.locator('main')
  // Turn modules on.
  for (const box of await main.locator('label:has(input[type=checkbox])').all()) {
    const text = (await box.innerText()).trim()
    const input = box.locator('input[type=checkbox]')
    if (enable.test(text) && !(await input.isChecked()) && await input.isEnabled()) await input.check().catch(() => {})
  }
  // Pick the first real option in every empty select.
  for (const select of await main.locator('select').all()) {
    if (!(await select.isVisible()) || !(await select.isEnabled())) continue
    if ((await select.inputValue()) !== '') continue
    const options = await select.locator('option').evaluateAll(list => list.map(o => ({ value: o.value, disabled: o.disabled })))
    const first = options.find(o => o.value && !o.disabled)
    if (first) await select.selectOption(first.value).catch(() => {})
  }
  // Fill empty text fields from their placeholder example.
  for (const field of await main.locator('input[type=text]:visible, input:not([type]):visible, textarea:visible').all()) {
    if ((await field.inputValue()) !== '' || !(await field.isEditable())) continue
    const placeholder = (await field.getAttribute('placeholder')) ?? ''
    if (/search|find|filter|any member|any moderator|anyone|account id/i.test(placeholder)) continue
    // Member pickers (role=combobox) take a pasted member ID.
    const sample = /^e\.g\. 1\d{16,19}$/.test(placeholder) || await field.getAttribute('role') === 'combobox' ? memberId : placeholder.replace(/^e\.g\.\s*/, '').trim()
    if (sample) await field.fill(sample).catch(() => {})
  }
  await tab.waitForTimeout(300)
  const pressed = []
  const buttons = await main.locator('button:visible').all()
  for (const button of buttons) {
    const label = (await button.innerText().catch(() => '')).trim().replace(/\s+/g, ' ')
    if (!submit.test(label) || !(await button.isEnabled().catch(() => false))) continue
    const before = calls.length
    await button.click({ timeout: 3_000 }).catch(error => pressed.push(`${label}: click failed ${error.message.split('\n')[0]}`))
    await tab.waitForLoadState('networkidle').catch(() => {})
    await tab.waitForTimeout(500)
    // A confirmation step inside the page.
    const confirm = main.locator('button:visible', { hasText: /^(confirm|yes|apply|ban|kick|timeout|continue)/i })
    if (await confirm.count() > 0 && calls.length === before) {
      await confirm.first().click({ timeout: 2_000 }).catch(() => {})
      await tab.waitForLoadState('networkidle').catch(() => {})
      await tab.waitForTimeout(500)
    }
    pressed.push(`${label} → ${calls.slice(before).join(' ; ') || 'no request'}`)
  }
  const notices = await main.locator('[role=status], [role=alert]').evaluateAll(list => list.map(el => `${el.getAttribute('role')}: ${el.textContent.trim().replace(/\s+/g, ' ').slice(0, 200)}`))
  await tab.screenshot({ path: `${out}/${view}.png`, fullPage: true })
  results.push({ view, pressed, notices, errors })
  console.log(`\n## ${view}\n  ${pressed.join('\n  ') || '(no submit buttons)'}\n  ${notices.filter(n => !/Loading/.test(n)).join('\n  ')}${errors.length ? '\n  ERR ' + errors.join('\n  ERR ') : ''}`)
  await tab.close()
}
await browser.close()
writeFileSync(`${out}/exercise.json`, JSON.stringify(results, null, 2))

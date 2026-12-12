// Sends every slash command and subcommand Prism registers (every module on) to a local app, signed like Discord,
// and prints each answer. Local only: needs fake-discord, a local database and `next start` (see README.md).
// Run: node --conditions=react-server --import tsx scripts/local/sweep-commands.ts <private-key.pem> <log> [label regex]
import { createPrivateKey, sign } from 'node:crypto'
import { readFileSync } from 'node:fs'
import postgres from 'postgres'
import { desiredGuildCommands } from '../../lib/community/commands'
import { readCommunity } from '../../lib/community/settings'
import { globalCommands } from '../../lib/discord/global-commands'

const [keyFile, logFile, only] = process.argv.slice(2)
const app = 'http://localhost:3000'
if (!keyFile || !logFile || !/^postgres:\/\/[^@]+@127\.0\.0\.1:/.test(process.env.SUPABASE_DATABASE_URL ?? '')) throw new Error('Local only: key, log and a 127.0.0.1 database.')
const key = createPrivateKey(readFileSync(keyFile, 'utf8'))
const ids = { guild: '1500000000000000001', app: '1500000000000000003', owner: '1500000000000000002', alice: '1500000000000000011',
  general: '1500000000000000211', voice: '1500000000000000221', role: '1500000000000000104', hub: '1500000000000000223',
  category: '1500000000000000210', staff: '1500000000000000103' }

// Every module on, with channels picked where a module needs one.
const raw: Record<string, unknown> = { musicEnabled: true }
const base = readCommunity({}) as unknown as Record<string, unknown>
for (const [name, value] of Object.entries(base)) {
  if (value && typeof value === 'object' && 'enabled' in value) raw[name] = { ...value, enabled: true,
    ...('channelId' in value ? { channelId: ids.general } : {}), ...('hubChannelId' in value ? { hubChannelId: ids.hub } : {}),
    // Tickets need a category and Chambers a lobby, or the settings parser keeps them off and /ticket and /voice go unregistered.
    ...('categoryId' in value ? { categoryId: ids.category } : {}), ...('lobbyChannelId' in value ? { lobbyChannelId: ids.voice } : {}),
    ...('staffRoleId' in value ? { staffRoleId: ids.staff } : {}) }
}
const settings = readCommunity(raw)
const sql = postgres(process.env.SUPABASE_DATABASE_URL!, { max: 1, onnotice: () => {} })
await sql`insert into prism.guilds (guild_id, name, settings_json) values (${ids.guild}, 'Fake guild', ${sql.json(raw as never)}::jsonb)
  on conflict (guild_id) do update set settings_json = excluded.settings_json`

type Opt = { type: number; name: string; required?: boolean; choices?: { value: unknown }[]; min_value?: number; options?: Opt[] }
const sample = (o: Opt): unknown => o.choices?.length ? o.choices[0]!.value
  : o.type === 3 ? (o.name === 'options' ? 'one, two, three' : o.name === 'query' ? 'lofi study' : o.name === 'name' ? 'Room' : 'hello world')
  : o.type === 4 || o.type === 10 ? Math.max(o.min_value ?? 1, 1) : o.type === 5 ? false
  : o.type === 6 ? ids.alice : o.type === 7 ? ids.general : o.type === 8 ? ids.role : 'x'
const fill = (opts: Opt[] = []) => opts.filter(o => o.required).map(o => ({ type: o.type, name: o.name, value: sample(o) }))

const cases: { label: string; name: string; options: unknown[] }[] = []
for (const command of [...globalCommands, ...desiredGuildCommands(settings)] as { name: string; options?: Opt[] }[]) {
  const subs = (command.options ?? []).filter(o => o.type === 1 || o.type === 2)
  if (!subs.length) { cases.push({ label: `/${command.name}`, name: command.name, options: fill(command.options) }); continue }
  for (const sub of subs) {
    if (sub.type === 2) for (const leaf of sub.options ?? []) cases.push({ label: `/${command.name} ${sub.name} ${leaf.name}`, name: command.name, options: [{ type: 2, name: sub.name, options: [{ type: 1, name: leaf.name, options: fill(leaf.options) }] }] })
    else cases.push({ label: `/${command.name} ${sub.name}`, name: command.name, options: [{ type: 1, name: sub.name, options: fill(sub.options) }] })
  }
}
const seen = new Set<string>()
const unique = cases.filter(c => !seen.has(c.label) && seen.add(c.label) && (!only || new RegExp(only).test(c.label)))

const member = { user: { id: ids.owner, username: 'owner', avatar: null }, roles: ['1500000000000000108'], permissions: String((1n << 50n) - 1n), joined_at: '2025-01-01T00:00:00Z' }
const resolved = { users: { [ids.alice]: { id: ids.alice, username: 'alice', avatar: null } }, members: { [ids.alice]: { roles: [], joined_at: '2025-02-01T00:00:00Z' } },
  channels: { [ids.general]: { id: ids.general, type: 0, name: 'general' } }, roles: { [ids.role]: { id: ids.role, name: 'VIP' } } }
const edits = () => readFileSync(logFile, 'utf8').trim().split('\n').flatMap(line => { try { return [JSON.parse(line)] } catch { return [] } })

let n = 0
const results: { label: string; verdict: string; text: string }[] = []
for (const c of unique) {
  const token = `sweep-${n++}-${Date.now()}`
  const payload = { id: String(1600000000000000000n + BigInt(n)), application_id: ids.app, type: 2, token, version: 1, locale: 'th', guild_locale: 'th',
    guild_id: ids.guild, channel_id: ids.general, channel: { id: ids.general, type: 0 }, member, app_permissions: String((1n << 50n) - 1n),
    data: { id: '1', type: 1, name: c.name, options: c.options, resolved } }
  const body = JSON.stringify(payload)
  const ts = String(Math.floor(Date.now() / 1000))
  const res = await fetch(`${app}/api/discord/interactions`, { method: 'POST', body,
    headers: { 'content-type': 'application/json', 'x-signature-timestamp': ts, 'x-signature-ed25519': sign(null, Buffer.from(ts + body), key).toString('hex') } })
  const json = await res.json().catch(() => null) as { type?: number; data?: Record<string, unknown> } | null
  let out: Record<string, unknown> | undefined = json?.data
  if (json?.type === 5) {
    for (let i = 0; i < 40 && !out?.content && !out?.embeds; i++) {
      await new Promise(r => setTimeout(r, 250))
      const hit = edits().reverse().find(e => typeof e.path === 'string' && e.path.includes(`/webhooks/${ids.app}/${token}/messages/@original`))
      out = hit?.body
    }
    out ??= { content: '(no edit within 10s)' }
  }
  const embedText = Array.isArray(out?.embeds) ? (out!.embeds as { title?: string; description?: string }[]).map(e => [e.title, e.description].filter(Boolean).join(' — ')).join(' | ') : ''
  const text = [typeof out?.content === 'string' ? out.content : '', embedText, out?.poll ? '[poll]' : '', out?.components ? '[buttons]' : ''].filter(Boolean).join(' ').replace(/\s+/g, ' ').slice(0, 220)
  const bad = !res.ok || /could not|ไม่ได้ ลอง|try again|does not support|ยังไม่รองรับ|no edit within|ผิดพลาด|error/i.test(text) || !text
  results.push({ label: c.label, verdict: !res.ok ? `HTTP ${res.status}` : bad ? 'CHECK' : 'ok', text })
}
await sql.end()
for (const r of results) console.log(`${r.verdict.padEnd(6)} ${r.label.padEnd(30)} ${r.text}`)
console.log(`\n${results.length} commands · ok ${results.filter(r => r.verdict === 'ok').length} · check ${results.filter(r => r.verdict !== 'ok').length}`)

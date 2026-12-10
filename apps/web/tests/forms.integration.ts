import assert from 'node:assert/strict'
import { test } from 'node:test'
import postgres from 'postgres'
import { dashboardConfig } from '../lib/dashboard/config'
import { permissionBits as p } from '../lib/discord/permissions'
import { finishForm, openForm } from '../lib/community/forms-server'
import { formModal, formOpenId, formReviewId, formSubmitId, parseFormAnswers, parseForms, type FormDefinition } from '../lib/community/forms'
import type { Runtime } from '../lib/community/runtime'

// Set PRISM_TEST_DATABASE_URL to a disposable Postgres with prism.guilds and migration 20261205000600 to run the database test.
const testDatabase = process.env.PRISM_TEST_DATABASE_URL
const origin = 'https://prism-bot-community.vercel.app'
const botId = '1970000000000000001'
const guildId = '1970000000000000002'
const panelChannel = '1970000000000000010'
const reviewChannel = '1970000000000000011'
const member = '1970000000000000021'
const reviewer = '1970000000000000022'
const roleId = '1970000000000000030'
const reviewerRole = '1970000000000000031'
const botRole = '1970000000000000032'
Object.assign(process.env, {
  DISCORD_APPLICATION_ID: botId, DISCORD_REDIRECT_URI: origin + '/api/auth/callback', DISCORD_BOT_TOKEN: 'fixture-bot',
  DISCORD_CLIENT_SECRET: 'fixture-secret', DASHBOARD_SESSION_SECRET: 'a7'.repeat(32),
  SUPABASE_DATABASE_URL: testDatabase ?? 'postgresql://fixture:test@127.0.0.1:1/fixture',
})

const form: FormDefinition = {
  id: 'staffapp', enabled: true, title: 'Staff application', description: 'Apply here', buttonLabel: 'Apply',
  questions: [
    { label: 'Age', style: 'short', required: true, placeholder: '' },
    { label: 'Why?', style: 'paragraph', required: false, placeholder: 'Tell us' },
  ],
  reviewChannelId: reviewChannel, approveRoleId: roleId, panelChannelId: null, panelMessageId: null,
}
const modalData = (answers: string[]) => ({ custom_id: formSubmitId(form.id),
  components: answers.map((value, index) => ({ type: 18, component: { type: 4, custom_id: 'q' + index, value } })) })
let nextId = 1970000000000000100n
const payload = (userId: string, extra: Record<string, unknown>, permissions = 0n, roles: string[] = []) => ({
  id: String(nextId++), guild_id: guildId, channel_id: panelChannel, locale: 'en-US',
  member: { user: { id: userId, username: 'fixture' }, roles, permissions: String(permissions) }, ...extra,
})

test('form settings are validated and the modal matches the questions', () => {
  assert.ok(parseForms({ forms: [form] }))
  assert.equal(parseForms({ forms: [{ ...form, reviewChannelId: null }] }), null, 'an open form needs a review channel')
  assert.equal(parseForms({ forms: [{ ...form, questions: [] }] }), null)
  assert.equal(parseForms({ forms: [{ ...form, questions: Array(6).fill(form.questions[0]) }] }), null)
  const modal = formModal(form)
  assert.equal(modal.components.length, 2)
  assert.equal((modal.components[1]!.component as { style?: number }).style, 2)
  assert.deepEqual(parseFormAnswers(form, modalData(['21', ''])), ['21', ''])
  assert.equal(parseFormAnswers(form, modalData(['', 'x'])), null, 'a required answer cannot be empty')
  assert.equal(parseFormAnswers(form, modalData(['21'])), null, 'every question must be answered once')
})

test('a dropdown question becomes a string select and its answer is the chosen text', () => {
  const choice = { label: 'Country', style: 'choice', required: true, placeholder: 'Pick one', options: ['Thailand', 'Japan'] }
  const withChoice = { ...form, questions: [choice] }
  assert.ok(parseForms({ forms: [withChoice] }))
  assert.equal(parseForms({ forms: [{ ...withChoice, questions: [{ ...choice, options: ['Only one'] }] }] }), null, 'at least two choices')
  assert.equal(parseForms({ forms: [{ ...withChoice, questions: [{ ...choice, options: ['A', 'A'] }] }] }), null, 'choices are different')
  assert.equal(parseForms({ forms: [{ ...form, questions: [{ ...form.questions[0], options: ['A', 'B'] }] }] }), null, 'only dropdowns have choices')
  const parsed = parseForms({ forms: [withChoice] })!.forms[0]!
  const component = formModal(parsed).components[0]!.component as { type: number; options: { label: string; value: string }[]; min_values: number }
  assert.equal(component.type, 3)
  assert.deepEqual(component.options, [{ label: 'Thailand', value: '0' }, { label: 'Japan', value: '1' }])
  assert.equal(component.min_values, 1)
  const submit = (values: string[]) => ({ components: [{ type: 18, component: { type: 3, custom_id: 'q0', values } }] })
  assert.deepEqual(parseFormAnswers(parsed, submit(['1'])), ['Japan'])
  assert.equal(parseFormAnswers(parsed, submit([])), null, 'required')
  assert.equal(parseFormAnswers(parsed, submit(['7'])), null, 'unknown choice')
})

test('a response is stored once, posted for review, and approval gives the role with an audit reason', { skip: !testDatabase && 'PRISM_TEST_DATABASE_URL is not set' }, async t => {
  const sql = postgres(testDatabase!, { max: 1 })
  t.after(() => sql.end())
  await sql`delete from prism_community.form_submissions where guild_id = ${guildId}`
  await sql`insert into prism.guilds (guild_id, name, settings_json) values (${guildId}, 'Forms', ${sql.json({ forms: { forms: [form] } })})
    on conflict (guild_id) do update set settings_json = excluded.settings_json`

  const calls: { method: string; path: string; body: Record<string, unknown>; reason: string | null }[] = []
  const roles = [
    { id: guildId, name: '@everyone', position: 0, permissions: '0', managed: false },
    { id: roleId, name: 'Staff', position: 2, permissions: '0', managed: false },
    { id: reviewerRole, name: 'Lead', position: 4, permissions: String(p.MANAGE_ROLES | p.MANAGE_MESSAGES), managed: false },
    { id: botRole, name: 'Prism', position: 5, permissions: String(p.MANAGE_ROLES), managed: true },
  ]
  const rt: Runtime = {
    config: dashboardConfig()!, botId, origin,
    async discord(path, init) {
      const method = init?.method ?? 'GET'
      const reason = new Headers(init?.headers).get('X-Audit-Log-Reason')
      calls.push({ method, path, body: init?.body ? JSON.parse(String(init.body)) : {}, reason: reason && decodeURIComponent(reason) })
      if (path === '/guilds/' + guildId) return Response.json({ id: guildId, owner_id: '1970000000000000099' })
      if (path === `/guilds/${guildId}/roles`) return Response.json(roles)
      if (path === `/guilds/${guildId}/members/${botId}`) return Response.json({ roles: [botRole] })
      if (method === 'PUT') return new Response(null, { status: 204 })
      return Response.json({ id: '1970000000000000500' })
    },
  }

  const modal = await openForm(rt, formOpenId(form.id), payload(member, { type: 3 }))
  assert.equal(typeof modal, 'object')
  assert.match(String(await openForm(rt, formOpenId('missing0'), payload(member, { type: 3 }))), /closed or no longer exists/)

  const submit = payload(member, { type: 5, data: modalData(['21', 'I like helping']) })
  assert.match(await finishForm(rt, formSubmitId(form.id), submit), /response was sent/)
  assert.match(await finishForm(rt, formSubmitId(form.id), submit), /response was sent/, 'a retried submit is not stored twice')
  assert.match(await finishForm(rt, formSubmitId(form.id), payload(member, { type: 5, data: modalData(['22', '']) })), /already have a response waiting/)
  const posts = calls.filter(call => call.method === 'POST' && call.path === `/channels/${reviewChannel}/messages`)
  assert.equal(posts.length, 1)
  assert.deepEqual(posts[0]!.body.allowed_mentions, { parse: [] })
  const [row] = await sql<{ id: number; review_message_id: string }[]>`select id::int, review_message_id from prism_community.form_submissions where guild_id = ${guildId}`
  assert.equal(row!.review_message_id, '1970000000000000500')

  const review = (userId: string, permissions: bigint, held: string[], action: 'approve' | 'deny') =>
    finishForm(rt, formReviewId(action, row!.id), payload(userId, { type: 3, channel_id: reviewChannel, message: { id: '1970000000000000500' } }, permissions, held))
  assert.match(await review(member, 0n, [], 'approve'), /need Manage Messages/)
  assert.match(await review(reviewer, p.MANAGE_MESSAGES, [], 'approve'), /need Manage Roles/, 'a role approval needs Manage Roles')
  assert.equal(calls.filter(call => call.method === 'PUT').length, 0)

  assert.match(await review(reviewer, p.MANAGE_MESSAGES | p.MANAGE_ROLES, [reviewerRole], 'approve'), /Approved by/)
  const put = calls.filter(call => call.method === 'PUT')
  assert.equal(put.length, 1)
  assert.equal(put[0]!.path, `/guilds/${guildId}/members/${member}/roles/${roleId}`)
  assert.match(put[0]!.reason ?? '', /Form Staff application approved/)
  assert.deepEqual(calls.filter(call => call.method === 'PATCH').at(-1)!.body.components, [], 'the review buttons are removed')
  assert.match(await review(reviewer, p.MANAGE_MESSAGES | p.MANAGE_ROLES, [reviewerRole], 'deny'), /already reviewed/)
})

test('a role above the reviewer blocks approval before anything is saved', { skip: !testDatabase && 'PRISM_TEST_DATABASE_URL is not set' }, async t => {
  const sql = postgres(testDatabase!, { max: 1 })
  t.after(() => sql.end())
  await sql`delete from prism_community.form_submissions where guild_id = ${guildId}`
  const [row] = await sql<{ id: number }[]>`insert into prism_community.form_submissions (guild_id, form_id, user_id, answers, interaction_id)
    values (${guildId}, ${form.id}, ${member}, ${sql.json(['21', ''])}, '1970000000000000900') returning id::int`
  const rt: Runtime = {
    config: dashboardConfig()!, botId, origin,
    async discord(path) {
      if (path === '/guilds/' + guildId) return Response.json({ id: guildId, owner_id: '1970000000000000099' })
      if (path === `/guilds/${guildId}/roles`) return Response.json([
        { id: guildId, name: '@everyone', position: 0, permissions: '0', managed: false },
        { id: roleId, name: 'Staff', position: 6, permissions: '0', managed: false },
        { id: botRole, name: 'Prism', position: 5, permissions: String(p.MANAGE_ROLES), managed: true },
      ])
      if (path === `/guilds/${guildId}/members/${botId}`) return Response.json({ roles: [botRole] })
      throw new Error('Unexpected write ' + path)
    },
  }
  const reply = await finishForm(rt, formReviewId('approve', row!.id),
    payload(reviewer, { type: 3, channel_id: reviewChannel }, p.MANAGE_MESSAGES | p.MANAGE_ROLES, []))
  assert.match(reply, /cannot be given/)
  const [still] = await sql<{ status: string }[]>`select status from prism_community.form_submissions where id = ${row!.id}`
  assert.equal(still!.status, 'pending')
})

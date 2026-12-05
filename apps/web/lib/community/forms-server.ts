import 'server-only'
import type { DashboardConfig } from '@/lib/dashboard/config'
import { database } from '@/lib/dashboard/database'
import { permissionBits as p } from '@/lib/discord/permissions'
import { nonceFor, readBotContext } from '@/lib/safety/engine'
import { assignableRoleIssues, describeRoleIssues } from '@/lib/safety/roles'
import { isSnowflake } from '@/types/discord'
import { readCommunitySettings } from './database'
import {
  formCopy, formDecisionText, formModal, formPanelPayload, formReviewPayload, parseFormAnswers, parseFormControl, type FormDefinition,
} from './forms'
import { readInteractionContext, type Runtime } from './runtime'
import { isRecord } from './settings'

const timeout = () => AbortSignal.timeout(3_000)
type Discord = (path: string, init?: RequestInit) => Promise<Response>

async function call(discord: Discord, path: string, method: string, payload?: unknown, reason?: string) {
  const response = await discord(path, {
    method,
    headers: { ...(payload === undefined ? {} : { 'Content-Type': 'application/json' }), ...(reason ? { 'X-Audit-Log-Reason': encodeURIComponent(reason) } : {}) },
    body: payload === undefined ? undefined : JSON.stringify(payload),
  }).catch(() => null)
  if (!response?.ok) { await response?.body?.cancel().catch(() => {}); return { ok: false, status: response?.status ?? 502, body: null } }
  return { ok: true, status: response.status, body: response.status === 204 ? null : await response.json().catch(() => null) as unknown }
}

const localeOf = (payload: Record<string, unknown>) => typeof payload.locale === 'string' && /^en(?:-[a-z]{2})?$/i.test(payload.locale) ? 'en' : 'th'

async function findForm(config: DashboardConfig, guildId: string, formId: string) {
  const settings = await readCommunitySettings(config, guildId)
  const form = settings?.forms.forms.find(item => item.id === formId)
  return form?.enabled && form.reviewChannelId ? form : null
}

// Panel button: answers with the form's modal. The caller races this against Discord's three-second limit.
export async function openForm(rt: Runtime, customId: string, payload: Record<string, unknown>) {
  const locale = localeOf(payload)
  const control = parseFormControl(customId)
  const context = readInteractionContext(payload)
  if (control?.action !== 'open' || !context) return formCopy.unavailable[locale]
  if (context.member.bot || (isRecord(payload.member) && payload.member.pending === true)) return formCopy.member[locale]
  const form = await findForm(rt.config, context.guildId, control.formId)
  return form ? formModal(form) : formCopy.unavailable[locale]
}

// Modal submit and the Approve / Deny buttons. Runs after a private deferral.
export async function finishForm(rt: Runtime, customId: string, payload: Record<string, unknown>): Promise<string> {
  const locale = localeOf(payload)
  const control = parseFormControl(customId)
  const context = readInteractionContext(payload)
  if (!control || !context || control.action === 'open') return formCopy.unavailable[locale]
  if (control.action === 'submit') {
    if (context.member.bot || !isSnowflake(payload.id)) return formCopy.member[locale]
    const form = await findForm(rt.config, context.guildId, control.formId)
    if (!form) return formCopy.unavailable[locale]
    const answers = parseFormAnswers(form, payload.data)
    if (!answers) return formCopy.invalid[locale]
    return submitForm(rt, context.guildId, form, context.member.userId, payload.id, answers, locale)
  }
  if (!('submissionId' in control)) return formCopy.unavailable[locale]
  if ((context.member.permissions & p.MANAGE_MESSAGES) === 0n && (context.member.permissions & p.ADMINISTRATOR) === 0n) return formCopy.staff[locale]
  return reviewForm(rt, context, control.action, control.submissionId, locale)
}

async function submitForm(rt: Runtime, guildId: string, form: FormDefinition, userId: string, interactionId: string, answers: string[], locale: 'th' | 'en') {
  const sql = database(rt.config)
  const saved = await sql.begin(async tx => {
    await tx`select pg_advisory_xact_lock(hashtextextended('prism:form:' || ${guildId} || ':' || ${form.id} || ':' || ${userId}, 0))`
    const [retry] = await tx<{ id: number; review_message_id: string | null }[]>`
      select id::int, review_message_id from prism_community.form_submissions where guild_id = ${guildId} and interaction_id = ${interactionId}`
    if (retry) return { id: retry.id, posted: !!retry.review_message_id }
    const [waiting] = await tx`select 1 from prism_community.form_submissions
      where guild_id = ${guildId} and form_id = ${form.id} and user_id = ${userId} and status = 'pending' limit 1`
    if (waiting) return 'pending' as const
    const [row] = await tx<{ id: number }[]>`
      insert into prism_community.form_submissions (guild_id, form_id, user_id, answers, interaction_id, review_channel_id)
      values (${guildId}, ${form.id}, ${userId}, ${tx.json(answers)}::jsonb, ${interactionId}, ${form.reviewChannelId})
      returning id::int`
    return { id: row!.id, posted: false }
  }).catch(() => null)
  if (!saved) return formCopy.failed[locale]
  if (saved === 'pending') return formCopy.pending[locale]
  if (saved.posted) return formCopy.saved[locale]
  const posted = await call(rt.discord, `/channels/${form.reviewChannelId}/messages`, 'POST', {
    ...formReviewPayload(form, saved.id, userId, answers), nonce: nonceFor(guildId, 'form', String(saved.id)), enforce_nonce: true,
  })
  const messageId = isRecord(posted.body) && isSnowflake(posted.body.id) ? posted.body.id : null
  if (!messageId) {
    // Nobody can review a response that never reached the channel, so it is removed and the member can send it again.
    await sql`delete from prism_community.form_submissions where id = ${saved.id} and review_message_id is null`.catch(() => {})
    return formCopy.review[locale]
  }
  await sql`update prism_community.form_submissions set review_message_id = ${messageId} where id = ${saved.id}`.catch(() => {})
  return formCopy.saved[locale]
}

async function reviewForm(rt: Runtime, context: NonNullable<ReturnType<typeof readInteractionContext>>, action: 'approve' | 'deny', submissionId: number, locale: 'th' | 'en') {
  const { guildId, member } = context
  const sql = database(rt.config)
  const [row] = await sql<{ formId: string; userId: string; status: string; answers: string[] }[]>`
    select form_id as "formId", user_id as "userId", status, answers from prism_community.form_submissions
    where guild_id = ${guildId} and id = ${submissionId}`.signal(timeout())
  if (!row) return formCopy.unavailable[locale]
  if (row.status !== 'pending') return formCopy.closed[locale]
  const settings = await readCommunitySettings(rt.config, guildId)
  const form = settings?.forms.forms.find(item => item.id === row.formId) ?? null
  const roleId = action === 'approve' ? form?.approveRoleId ?? null : null

  // The role is checked before the decision is saved, so an approval never silently skips the role.
  if (roleId) {
    if ((member.permissions & (p.MANAGE_ROLES | p.ADMINISTRATOR)) === 0n) return formCopy.roles[locale]
    const bot = await readBotContext(rt, guildId).catch(() => null)
    if (!bot) return formCopy.failed[locale]
    if ((bot.botBits & p.MANAGE_ROLES) === 0n) return locale === 'th' ? 'Prism ต้องมีสิทธิ์ Manage Roles เพื่อให้บทบาท' : 'Prism needs Manage Roles to give the role.'
    const issues = assignableRoleIssues({ roles: bot.roles, roleIds: [roleId], guildId, botRoles: bot.botRoles,
      viewer: { roles: member.roles, owner: bot.ownerId === member.userId } })
    if (issues.length) return (locale === 'th' ? 'ให้บทบาทนี้ไม่ได้: ' : 'That role cannot be given: ') + describeRoleIssues(issues)
  }

  const status = action === 'approve' ? 'approved' : 'denied'
  const [decided] = await sql<{ id: number }[]>`
    update prism_community.form_submissions set status = ${status}, reviewed_by = ${member.userId}, reviewed_at = now()
    where guild_id = ${guildId} and id = ${submissionId} and status = 'pending' returning id::int`.signal(timeout())
  if (!decided) return formCopy.closed[locale]

  let roleProblem: string | null = null
  if (roleId) {
    const given = await call(rt.discord, `/guilds/${guildId}/members/${row.userId}/roles/${roleId}`, 'PUT', undefined,
      `Form ${form?.title ?? row.formId} approved by ${member.name}`.slice(0, 400))
    if (!given.ok) roleProblem = given.status === 404 ? (locale === 'th' ? 'สมาชิกออกจากเซิร์ฟเวอร์แล้ว' : 'the member left the server') : `Discord ${given.status}`
  }
  const outcome = formDecisionText(locale, status, member.userId, roleProblem)
  if (context.messageId && form) {
    const review = formReviewPayload(form, submissionId, row.userId, row.answers)
    await call(rt.discord, `/channels/${context.channelId}/messages/${context.messageId}`, 'PATCH',
      { embeds: review.embeds, content: outcome, allowed_mentions: { parse: [] }, components: [] })
  }
  // Best effort: the member hears the result if their DMs are open.
  const dm = await call(rt.discord, '/users/@me/channels', 'POST', { recipient_id: row.userId })
  if (isRecord(dm.body) && isSnowflake(dm.body.id)) {
    const title = form?.title ?? 'form'
    await call(rt.discord, `/channels/${dm.body.id}/messages`, 'POST', {
      allowed_mentions: { parse: [] }, nonce: nonceFor(guildId, 'form-result', String(submissionId)), enforce_nonce: true,
      content: status === 'approved' ? `✅ Your response to “${title}” was approved.` : `Your response to “${title}” was not approved.`,
    })
  }
  return outcome
}

// ---------- Dashboard ----------

export type FormSubmissionRow = { id: number; formId: string; userId: string; status: string; answers: string[]; createdAt: string; reviewedBy: string | null }

export async function listFormSubmissions(config: DashboardConfig, guildId: string, formId: string | null) {
  return database(config)<FormSubmissionRow[]>`
    select id::int, form_id as "formId", user_id as "userId", status, answers, created_at::text as "createdAt", reviewed_by as "reviewedBy"
    from prism_community.form_submissions where guild_id = ${guildId} ${formId ? database(config)`and form_id = ${formId}` : database(config)``}
    order by id desc limit 25`.signal(timeout())
}

export async function formCounts(config: DashboardConfig, guildId: string) {
  const rows = await database(config)<{ formId: string; pending: number; total: number }[]>`
    select form_id as "formId", count(*) filter (where status = 'pending')::int as pending, count(*)::int as total
    from prism_community.form_submissions where guild_id = ${guildId} group by form_id`.signal(timeout())
  return Object.fromEntries(rows.map(row => [row.formId, { pending: row.pending, total: row.total }]))
}

// Posts the panel, or edits it in place when it already lives in the same channel. Returns the message id.
export async function publishFormPanel(discord: Discord, form: FormDefinition, channelId: string): Promise<{ messageId: string } | { status: number }> {
  const payload = formPanelPayload(form)
  if (form.panelChannelId === channelId && form.panelMessageId) {
    const edited = await call(discord, `/channels/${channelId}/messages/${form.panelMessageId}`, 'PATCH', payload)
    if (edited.ok) return { messageId: form.panelMessageId }
    if (edited.status !== 404) return { status: edited.status }
  }
  const posted = await call(discord, `/channels/${channelId}/messages`, 'POST', {
    ...payload, nonce: nonceFor(channelId, 'form-panel', form.id, form.panelMessageId ?? ''), enforce_nonce: true,
  })
  return isRecord(posted.body) && isSnowflake(posted.body.id) ? { messageId: posted.body.id } : { status: posted.status }
}

export async function saveFormPanel(config: DashboardConfig, guildId: string, formId: string, channelId: string, messageId: string) {
  await database(config)`
    update prism.guilds set settings_json = jsonb_set(settings_json, '{forms,forms}', (
      select coalesce(jsonb_agg(case when form->>'id' = ${formId}
        then form || jsonb_build_object('panelChannelId', ${channelId}::text, 'panelMessageId', ${messageId}::text) else form end order by n), '[]'::jsonb)
      from jsonb_array_elements(settings_json->'forms'->'forms') with ordinality as items(form, n)))
    where guild_id = ${guildId} and jsonb_typeof(settings_json->'forms'->'forms') = 'array'`.signal(timeout())
}

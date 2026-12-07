import { randomUUID } from 'node:crypto'
import type { NextRequest } from 'next/server'
import { createSettingsRateLimiter } from '@/lib/dashboard/settings-request'
import { recordAudit } from '@/lib/safety/database'
import { authorize, fail, json } from '@/lib/safety/request'
import { isRecord } from '@/lib/notifications/template'
import { cancelRun, createRun, leaseRun, readLatestRun, readRun } from '@/lib/server-setup/database'
import { changedNames, readSetupContext, runBatch, type SetupContext } from '@/lib/server-setup/discord'
import { buildPlan, parseOptions, type Plan, type SetupOptions } from '@/lib/server-setup/plan'
import { plainName } from '@/lib/server-setup/names'
import { discordFailureResponse } from '@/lib/dashboard/discord'

export const runtime = 'nodejs'
export const maxDuration = 30

const reads = createSettingsRateLimiter(20, 60_000, 1024)
const writes = createSettingsRateLimiter(40, 60_000, 1024)
const batchBudgetMs = 18_000
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/

type Change =
  | { action: 'plan'; options: SetupOptions }
  | { action: 'start'; options: SetupOptions; fingerprint: string; confirm: true }
  | { action: 'continue' | 'cancel'; runId: string }

function parseChange(value: unknown): Change | null {
  if (!isRecord(value)) return null
  if (value.action === 'plan' || value.action === 'start') {
    const options = parseOptions(value.options)
    if (!options) return null
    if (value.action === 'plan') return { action: 'plan', options }
    return value.confirm === true && typeof value.fingerprint === 'string' && /^[0-9a-f]{8}$/.test(value.fingerprint)
      ? { action: 'start', options, fingerprint: value.fingerprint, confirm: true } : null
  }
  if ((value.action === 'continue' || value.action === 'cancel') && typeof value.runId === 'string' && uuid.test(value.runId)) return { action: value.action, runId: value.runId }
  return null
}

// Role creation also needs Prism to hold a role above @everyone, so new roles land below it.
function planFor(options: SetupOptions, context: SetupContext): Plan {
  const plan = buildPlan(options, context.snapshot)
  if (context.botTopPosition > 0) return plan
  for (const item of plan.items) if (item.kind === 'role' && item.action === 'create' && !item.blocked.includes('manage_roles')) item.blocked.push('manage_roles')
  return { ...plan, canApply: false }
}

function permissionSummary(context: SetupContext) {
  const shared = BigInt(context.snapshot.shared)
  return {
    manageChannels: (shared & (1n << 4n)) !== 0n, manageRoles: (shared & (1n << 28n)) !== 0n,
    community: context.snapshot.features.includes('COMMUNITY'),
    channelCount: context.snapshot.channels.length, roleCount: context.snapshot.roles.length,
  }
}

export async function GET(request: NextRequest) {
  const auth = await authorize(request, false, reads)
  if (auth instanceof Response) return auth
  try {
    const [context, run] = await Promise.all([readSetupContext(auth.bot, auth.guildId, auth.viewer.id), readLatestRun(auth.config, auth.guildId)])
    if (!context) return fail(403, 'Add Prism to this server before using Server setup.')
    return json({ permissions: permissionSummary(context), run, changedNames: run ? changedNames(run.items).map(item => item.key) : [] })
  } catch (error) {
    return discordFailureResponse(error) ?? fail(502, 'Could not load Server setup.')
  }
}

export async function POST(request: NextRequest) {
  const auth = await authorize(request, true, writes, 16_384, changes => parseChange(changes) ? null : 'Check the template, style and names.')
  if (auth instanceof Response) return auth
  const change = parseChange(auth.changes)!
  const deadline = Date.now() + batchBudgetMs
  try {
    const context = await readSetupContext(auth.bot, auth.guildId, auth.viewer.id)
    if (!context) return fail(403, 'Prism or your account cannot read this server.')

    if (change.action === 'plan') return json({ plan: planFor(change.options, context), permissions: permissionSummary(context) })

    if (change.action === 'start') {
      const plan = planFor(change.options, context)
      if (plan.fingerprint !== change.fingerprint) return json({ error: 'The server changed since the preview. Review the new plan before confirming.', plan }, 409)
      if (!plan.canApply) return json({ error: 'Resolve the blocked, undecided or over-limit items first.', plan }, 409)
      const runId = randomUUID()
      const created = await createRun(auth.config, { id: runId, guildId: auth.guildId, actorId: auth.viewer.id, options: change.options, fingerprint: plan.fingerprint },
        plan.items.map((item, position) => ({
          key: item.key, position, kind: item.kind, parentKey: item.parentKey, plannedName: item.name, plainName: plainName(item.base, item.kind),
          action: item.action, details: { discordType: item.discordType, readOnly: item.readOnly, color: item.color, permissions: item.permissions, existingId: item.existingId },
        })))
      if (!created) return fail(409, 'Another setup run is unfinished for this server. Continue or cancel it first.')
      await recordAudit(auth.config, auth.guildId, auth.guildName, { actorId: auth.viewer.id, eventType: 'server_setup.started',
        details: { runId, templateId: change.options.templateId, styleId: change.options.styleId, tier: change.options.tier, create: plan.counts.create, reuse: plan.counts.reuse } }).catch(() => {})
      return await processRun(auth, runId, context, deadline)
    }

    if (change.action === 'cancel') {
      if (!await cancelRun(auth.config, auth.guildId, change.runId)) return fail(409, 'This run is busy or already finished. Refresh and try again.')
      await recordAudit(auth.config, auth.guildId, auth.guildName, { actorId: auth.viewer.id, eventType: 'server_setup.cancelled', details: { runId: change.runId } }).catch(() => {})
      return json({ run: await readRun(auth.config, auth.guildId, change.runId) })
    }

    return await processRun(auth, change.runId, context, deadline)
  } catch {
    return fail(502, 'Discord or the database did not confirm the setup step. Refresh, then continue.')
  }
}

async function processRun(auth: Exclude<Awaited<ReturnType<typeof authorize>>, Response>, runId: string, context: SetupContext, deadline: number) {
  if (!await leaseRun(auth.config, auth.guildId, runId)) {
    const run = await readRun(auth.config, auth.guildId, runId)
    if (!run) return fail(404, 'This setup run was not found.')
    return json({ run, result: { status: run.status, retryAfter: run.status === 'running' ? 5 : null, message: run.status === 'running' ? 'Another request is working on this run.' : null } })
  }
  const run = await readRun(auth.config, auth.guildId, runId)
  if (!run) return fail(404, 'This setup run was not found.')
  const result = await runBatch({ bot: auth.bot, config: auth.config, guildId: auth.guildId, actorId: auth.viewer.id, run, deadline, context })
  const latest = await readRun(auth.config, auth.guildId, runId)
  if (result.status === 'completed' && latest) {
    await recordAudit(auth.config, auth.guildId, auth.guildName, { actorId: auth.viewer.id, eventType: 'server_setup.completed',
      details: { runId, created: latest.items.filter(item => item.action === 'create' && item.status === 'done').length, renamedByDiscord: changedNames(latest.items).length } }).catch(() => {})
  }
  return json({ run: latest, result, changedNames: latest ? changedNames(latest.items).map(item => item.key) : [] })
}

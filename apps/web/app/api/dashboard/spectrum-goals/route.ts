import type { NextRequest } from 'next/server'
import { createSettingsRateLimiter } from '@/lib/dashboard/settings-request'
import { permissionBits as p } from '@/lib/discord/permissions'
import { canUseNotificationChannel, listVisibleGuildChannels } from '@/lib/notifications/discord'
import { authorize, fail, has, json, readGuildContext } from '@/lib/safety/request'
import { assignableRoleIssues, describeRoleIssues } from '@/lib/safety/roles'
import { pickerChannels, pickerRoles } from '@/lib/community/request'
import { isRecord } from '@/lib/community/settings'
import { createGoal, endGoal, listGoals, parseGoalInput } from '@/lib/community/goals-server'
import { premiumLimits } from '@/lib/premium/server'
import { parseSpectrumSettings, readSpectrumSettings, saveSpectrumSettings } from '@/lib/community/spectrum-server'
import { spectrumProblem } from '@/lib/community/activity'
import { discordFailureResponse } from '@/lib/dashboard/discord'

// Dashboard → Spectrum & goals: the colour roles and the server goals. Both use the Light (levels) staff access.
export const runtime = 'nodejs'
export const maxDuration = 30
const reads = createSettingsRateLimiter(30, 60_000, 1024)
const writes = createSettingsRateLimiter(10, 60_000, 1024)
const invalid = 'Check the fields and their limits.'
const problem = (value: unknown) => isRecord(value) && value.action === 'spectrum' ? spectrumProblem(value.settings)
  : isRecord(value) && value.action === 'create-goal' ? 'Give the goal a name, a target from 1 to 1,000,000 and a channel. Shards go up to 100,000 and one-off goals last 1–30 days.' : invalid

type Change = { action: 'spectrum'; settings: unknown } | { action: 'create-goal'; goal: unknown } | { action: 'end-goal'; id: string }
function readChange(value: unknown): Change | null {
  if (!isRecord(value)) return null
  if (value.action === 'spectrum' && parseSpectrumSettings(value.settings)) return { action: 'spectrum', settings: value.settings }
  if (value.action === 'create-goal' && parseGoalInput(value.goal)) return { action: 'create-goal', goal: value.goal }
  if (value.action === 'end-goal' && typeof value.id === 'string' && /^[1-9][0-9]{0,15}$/.test(value.id)) return { action: 'end-goal', id: value.id }
  return null
}

export async function GET(request: NextRequest) {
  const auth = await authorize(request, false, reads, 4096, undefined, 'levels')
  if (auth instanceof Response) return auth
  const { config, bot, viewer, guildId } = auth
  try {
    const [context, channels, spectrum, goals, { goals: goalLimit }] = await Promise.all([
      readGuildContext(bot, guildId, viewer.id), listVisibleGuildChannels(bot, guildId, viewer.id),
      readSpectrumSettings(config, guildId), listGoals(config, guildId), premiumLimits(config, guildId),
    ])
    if (!context || !channels) return fail(403, 'Prism can’t see this server. Add Prism (or re-add it if it was removed), then refresh.')
    return json({
      spectrum, goals, goalLimit, roles: pickerRoles(context, guildId), channels: pickerChannels(channels, [0, 5]),
      manageRoles: { you: context.owner || has(context.viewerBits, p.MANAGE_ROLES), prism: has(context.botBits, p.MANAGE_ROLES) },
    })
  } catch (error) {
    return discordFailureResponse(error) ?? fail(502, 'Could not reach Discord or the settings database. Try again.')
  }
}

export async function POST(request: NextRequest) {
  const auth = await authorize(request, true, writes, 4096, changes => readChange(changes) ? null : problem(changes), 'levels')
  if (auth instanceof Response) return auth
  const change = readChange(auth.changes)
  if (!change) return fail(400, problem(auth.changes))
  const { config, bot, guildId, guildName, viewer } = auth
  try {
    if (change.action === 'end-goal') return await endGoal(config, guildId, change.id) ? json({ saved: true }) : fail(404, 'That goal has already ended.')
    const context = await readGuildContext(bot, guildId, viewer.id)
    if (!context) return fail(403, 'Prism can’t see this server. Add Prism (or re-add it if it was removed), then refresh.')
    const checkRoles = (roleIds: string[]) => {
      if (!roleIds.length) return null
      if (!(context.owner || has(context.viewerBits, p.MANAGE_ROLES)) || !has(context.botBits, p.MANAGE_ROLES))
        return 'Your account and Prism both need Manage Roles to give these roles.'
      const issues = assignableRoleIssues({ roles: context.roles, roleIds, guildId, botRoles: context.botRoles, viewer: { roles: context.viewerRoles, owner: context.owner } })
      return issues.length ? 'Prism cannot give these roles: ' + describeRoleIssues(issues) + '.' : null
    }
    if (change.action === 'spectrum') {
      const settings = parseSpectrumSettings(change.settings)!
      const problem = checkRoles(Object.values(settings.roles))
      if (problem) return fail(403, problem)
      await saveSpectrumSettings(config, guildId, guildName, settings)
      return json({ saved: true })
    }
    const goal = parseGoalInput(change.goal)!
    const problem = checkRoles(goal.rewardRoleId ? [goal.rewardRoleId] : [])
    if (problem) return fail(403, problem)
    if (!await canUseNotificationChannel(bot, guildId, goal.channelId, viewer.id, true))
      return fail(403, 'Choose a channel where you and Prism can view and send messages with embeds.')
    const { goals: goalLimit } = await premiumLimits(config, guildId)
    const id = await createGoal(config, guildId, guildName, goal, goalLimit)
    return id ? json({ saved: true, id }) : fail(409, `A server can run up to ${goalLimit} goals at once. End one first, or try Prism Premium for more.`)
  } catch {
    return fail(502, 'Could not reach Discord or the settings database. Try again.')
  }
}

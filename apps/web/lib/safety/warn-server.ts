import 'server-only'
import type { DashboardConfig } from '@/lib/dashboard/config'
import { changeDiscordResource, ResourceError } from '@/lib/dashboard/discord-resources'
import { highestRole, roleAbove } from '@/lib/dashboard/role-hierarchy'
import { permissionBits as p } from '@/lib/discord/permissions'
import { discordFetch, type DiscordBotConfig } from '@/lib/notifications/discord'
import { isRecord } from '@/lib/notifications/template'
import { caseTypeFor } from './cases'
import { readSafetySettings, readWarnings, recordAudit } from './database'
import { nonceFor } from './engine'
import { has, readGuildContext } from './request'
import { isImmune } from './roles'
import type { EscalationAction } from './settings'

export type WarnInput = { guildId: string; guildName: string; actorId: string; userId: string; reason: string; notify: boolean; source: 'dashboard' | 'command' }
export type Escalation = { action: EscalationAction; minutes: number; warnings: number; windowDays: number; applied: boolean; problem: string | null }
export type WarnResult =
  | { ok: true; notified: boolean | null; escalation: Escalation | null }
  | { ok: false; status: number; message: string }

const refuse = (status: number, message: string): WarnResult => ({ ok: false, status, message })

/**
 * Records a warning after the same checks as every other moderation action, from the dashboard or /warn:
 * the moderator needs Timeout Members and must outrank the member; the owner, Prism, the moderator and protected
 * roles are never targets. When automatic punishment is on and this warning is exactly the configured count inside
 * the window, Prism applies the punishment with the moderator's own permissions, so it can never exceed them.
 */
export async function issueWarning(config: DashboardConfig, bot: DiscordBotConfig, input: WarnInput): Promise<WarnResult> {
  const { guildId, guildName, actorId, userId, reason } = input
  const [context, member] = await Promise.all([
    readGuildContext(bot, guildId, actorId),
    discordFetch(bot, '/guilds/' + guildId + '/members/' + userId).then(response => response.ok ? response.json() : null),
  ])
  if (!context) return refuse(403, 'Prism can’t see this server. Add Prism (or re-add it if it was removed), then refresh.')
  if (!context.owner && !has(context.viewerBits, p.MODERATE_MEMBERS)) return refuse(403, 'You need the Timeout Members permission to warn members.')
  if (!isRecord(member) || !Array.isArray(member.roles)) return refuse(404, 'That member is not in this server.')
  if (userId === actorId || userId === context.ownerId || userId === bot.discordBotId)
    return refuse(403, 'Choose another member. You cannot warn yourself, the server owner, or Prism.')
  if (!context.owner && !roleAbove(context.viewerTop, highestRole(context.roles, member.roles)))
    return refuse(403, 'Choose a member below your highest role.')
  const settings = await readSafetySettings(config, guildId)
  const immunityRoleIds = settings?.immunityRoles.roleIds ?? []
  if (isImmune(member.roles, immunityRoleIds)) return refuse(403, 'This member has a protected role.')

  let notified: boolean | null = null
  if (input.notify) {
    const dm = await discordFetch(bot, '/users/@me/channels', {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ recipient_id: userId }),
    })
    const channel: unknown = dm.ok ? await dm.json() : null
    const sent = isRecord(channel) && typeof channel.id === 'string' ? await discordFetch(bot, '/channels/' + channel.id + '/messages', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        allowed_mentions: { parse: [] }, nonce: nonceFor(guildId, 'warn', userId, actorId, reason), enforce_nonce: true,
        embeds: [{ title: 'You received a warning in ' + guildName.slice(0, 200), description: reason, color: 0xf59e0b }],
      }),
    }) : null
    await sent?.body?.cancel().catch(() => {})
    notified = !!sent?.ok
  }
  // Retried within two minutes, the same warning is stored once.
  await recordAudit(config, guildId, guildName, { actorId, eventType: 'moderation.warn', details: { targetId: userId, reason, source: input.source } }, undefined, 120)

  const rule = settings?.warnEscalation
  if (!rule?.enabled) return { ok: true, notified, escalation: null }
  const { recent } = await readWarnings(config, guildId, userId, rule.windowDays, 1)
  if (recent !== rule.warnings) return { ok: true, notified, escalation: null }

  const minutes = rule.action === 'timeout' ? rule.timeoutMinutes : 0
  const note = `Automatic: ${recent} warnings in ${rule.windowDays} days`
  const escalation: Escalation = { action: rule.action, minutes, warnings: recent, windowDays: rule.windowDays, applied: false, problem: null }
  try {
    await changeDiscordResource(bot, guildId, actorId, { kind: 'moderation', action: rule.action, userId, minutes, reason: note },
      { immunityRoleIds, via: 'Prism automatic punishment' })
    escalation.applied = true
  } catch (error) {
    escalation.problem = error instanceof ResourceError ? error.message : 'Discord could not confirm the action.'
    return { ok: true, notified, escalation }
  }
  const type = caseTypeFor(rule.action, minutes)
  await recordAudit(config, guildId, guildName, { actorId, eventType: 'moderation.' + type,
    details: { targetId: userId, reason: note, source: 'escalation', ...(type === 'timeout' && { minutes }) } }, undefined, 120).catch(() => {})
  return { ok: true, notified, escalation }
}

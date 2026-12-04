import 'server-only'
import type { DashboardConfig } from '@/lib/dashboard/config'
import { database } from '@/lib/dashboard/database'
import { eligibleButtonRoles } from '@/lib/discord/button-roles'
import { discordFetch, discordRead, type DiscordBotConfig } from '@/lib/notifications/discord'
import { isRecord } from '@/lib/notifications/template'
import type { ReactionRole, ReactionRoleChange, ReactionRoleEvent } from './reaction-roles'

const timeout = () => AbortSignal.timeout(3000)

export async function listReactionRoles(config: DashboardConfig, guildId: string) {
  return database(config)<ReactionRole[]>`
    select channel_id as "channelId", message_id as "messageId", role_id as "roleId", reaction_key as key, enabled
    from prism_community.reaction_roles where guild_id = ${guildId}
    order by message_id, reaction_key
  `.signal(timeout())
}

export async function reserveReactionRole(config: DashboardConfig, guildId: string, guildName: string, change: Extract<ReactionRoleChange, { action: 'add' }>) {
  const sql = database(config)
  return sql.begin(async tx => {
    await tx`select pg_advisory_xact_lock(hashtextextended('prism:reaction-roles:' || ${guildId}, 0))`.signal(timeout())
    await tx`insert into prism.guilds (guild_id, name) values (${guildId}, ${guildName.slice(0, 100) || guildId})
      on conflict (guild_id) do nothing`.signal(timeout())
    const [saved] = await tx<{ saved: boolean }[]>`
      insert into prism_community.reaction_roles (guild_id, channel_id, message_id, role_id, reaction_key)
      select ${guildId}, ${change.channelId}, ${change.messageId}, ${change.roleId}, ${change.reaction.key}
      where (select count(*) from prism_community.reaction_roles where guild_id = ${guildId}) < 30
      on conflict do nothing returning true as saved
    `.signal(timeout())
    return !!saved
  })
}

export async function finishReactionRole(config: DashboardConfig, guildId: string, change: Extract<ReactionRoleChange, { action: 'add' }>) {
  const [updated] = await database(config)<{ saved: boolean }[]>`
    update prism_community.reaction_roles set enabled = true
    where guild_id = ${guildId} and channel_id = ${change.channelId} and message_id = ${change.messageId}
      and reaction_key = ${change.reaction.key} and role_id = ${change.roleId} and not enabled
    returning true as saved
  `.signal(timeout())
  return !!updated
}

export async function deleteReactionRole(config: DashboardConfig, guildId: string, change: Pick<ReactionRole, 'channelId' | 'messageId' | 'key'>, pendingRoleId?: string) {
  const sql = database(config)
  const pending = pendingRoleId ? sql`and role_id = ${pendingRoleId} and not enabled` : sql``
  await sql`
    delete from prism_community.reaction_roles where guild_id = ${guildId} and channel_id = ${change.channelId}
      and message_id = ${change.messageId} and reaction_key = ${change.key} ${pending}
  `.signal(timeout())
}

export async function applyReactionRole(config: DashboardConfig, bot: DiscordBotConfig, event: ReactionRoleEvent) {
  if (event.userId === bot.discordBotId) return
  const sql = database(config)
  const { guildId, channelId, messageId, key, userId } = event
  const [rule] = await sql<{ roleId: string; granted: boolean }[]>`
    select role_id as "roleId", exists (
      select 1 from prism_community.reaction_role_grants g
      where g.guild_id = r.guild_id and g.message_id = r.message_id and g.reaction_key = r.reaction_key and g.user_id = ${userId}
    ) as granted
    from prism_community.reaction_roles r
    where guild_id = ${guildId} and channel_id = ${channelId} and message_id = ${messageId} and reaction_key = ${key} and enabled
  `.signal(timeout())
  if (!rule || (event.action === 'remove' && !rule.granted)) return

  const memberPath = `/guilds/${guildId}/members/${userId}`
  const member = await discordRead(bot, memberPath)
  if (!isRecord(member) || !Array.isArray(member.roles) || !isRecord(member.user) || member.user.bot === true) return
  const alreadyHasRole = member.roles.includes(rule.roleId)
  if (event.action === 'add' && alreadyHasRole) return // Do not claim ownership of an independently assigned role.

  if (event.action === 'add' || alreadyHasRole) {
    const eligible = await eligibleButtonRoles(bot, guildId)
    if (!eligible?.some(role => role.id === rule.roleId)) return
    const response = await discordFetch(bot, `${memberPath}/roles/${rule.roleId}`, {
      method: event.action === 'add' ? 'PUT' : 'DELETE',
      headers: { 'X-Audit-Log-Reason': 'Prism reaction role' },
    })
    await response.body?.cancel().catch(() => {})
    if (response.status === 429 || response.status >= 500) throw new Error('Discord role change could not be confirmed.')
    if (!response.ok) return
  }

  if (event.action === 'add') {
    await sql`insert into prism_community.reaction_role_grants (guild_id, message_id, reaction_key, user_id)
      select guild_id, message_id, reaction_key, ${userId} from prism_community.reaction_roles
      where guild_id = ${guildId} and message_id = ${messageId} and reaction_key = ${key} and role_id = ${rule.roleId} and enabled
      on conflict do nothing`.signal(timeout())
  } else {
    await sql`delete from prism_community.reaction_role_grants
      where guild_id = ${guildId} and message_id = ${messageId} and reaction_key = ${key} and user_id = ${userId}`.signal(timeout())
  }
}

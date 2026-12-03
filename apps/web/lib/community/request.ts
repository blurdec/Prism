import 'server-only'
import type { GuildContext } from '@/lib/safety/request'
import { assignableRoleIssues } from '@/lib/safety/roles'

// Role list for dashboard pickers, with the reason Prism could not hand out each role (or null).
export function pickerRoles(context: GuildContext, guildId: string) {
  return context.roles.filter(role => role.id !== guildId).sort((a, b) => b.position - a.position).map(role => ({
    id: role.id, name: role.name, managed: role.managed,
    assignIssue: assignableRoleIssues({ roles: context.roles, roleIds: [role.id], guildId, botRoles: context.botRoles,
      viewer: { roles: context.viewerRoles, owner: context.owner } })[0]?.issue ?? null,
  }))
}

export type PickerChannel = { id: string; name: string; type: number; parentId: string | null }

export function pickerChannels(channels: PickerChannel[], types: number[]) {
  return channels.filter(channel => types.includes(channel.type)).map(({ id, name, type, parentId }) => ({ id, name, type, parentId }))
}

export function pageNumber(value: string | null) {
  const page = Number(value ?? '1')
  return Number.isInteger(page) && page >= 1 && page <= 500 ? page : null
}

export const relayConfigured = () => (process.env.PRISM_MEMBER_EVENTS_TOKEN?.trim().length ?? 0) >= 32

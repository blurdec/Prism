import { permissionBits as p } from '../discord/permissions'
import { highestRole, roleAbove, type HierarchyRole } from '../dashboard/role-hierarchy'

// Roles Prism refuses to hand out automatically: anything that grants moderation or server control.
export const dangerousRolePermissions = p.ADMINISTRATOR | p.MANAGE_GUILD | p.MANAGE_ROLES | p.MANAGE_CHANNELS
  | p.KICK_MEMBERS | p.BAN_MEMBERS | p.MODERATE_MEMBERS | p.MANAGE_MESSAGES | p.MANAGE_WEBHOOKS | (1n << 17n)

export type RoleIssue = 'missing' | 'everyone' | 'managed' | 'dangerous' | 'above-prism' | 'above-you'

export const roleIssueText: Record<RoleIssue, string> = {
  missing: 'no longer exists in Discord',
  everyone: 'is @everyone',
  managed: 'is managed by an integration',
  dangerous: 'grants moderation or administrator permissions',
  'above-prism': 'is not below Prism’s highest role',
  'above-you': 'is not below your highest role',
}

export function assignableRoleIssues(input: {
  roles: HierarchyRole[]; roleIds: string[]; guildId: string; botRoles: unknown[]
  viewer?: { roles: unknown[]; owner: boolean }
}) {
  const botTop = highestRole(input.roles, input.botRoles)
  const viewerTop = input.viewer && highestRole(input.roles, input.viewer.roles)
  return input.roleIds.flatMap(id => {
    const role = input.roles.find(item => item.id === id)
    const issue: RoleIssue | null = !role ? 'missing'
      : role.id === input.guildId ? 'everyone'
        : role.managed ? 'managed'
          : (role.permissions & dangerousRolePermissions) !== 0n ? 'dangerous'
            : !roleAbove(botTop, role) ? 'above-prism'
              : input.viewer && !input.viewer.owner && !roleAbove(viewerTop, role) ? 'above-you' : null
    return issue ? [{ id, name: role?.name ?? id, issue }] : []
  })
}

export function describeRoleIssues(issues: { name: string; issue: RoleIssue }[]) {
  return issues.map(item => `${item.name} ${roleIssueText[item.issue]}`).join('; ')
}

export function isImmune(memberRoles: unknown[], immunityRoleIds: string[]) {
  return memberRoles.some(role => typeof role === 'string' && immunityRoleIds.includes(role))
}

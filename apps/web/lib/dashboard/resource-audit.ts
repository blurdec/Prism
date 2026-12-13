import type { ResourceChange } from './resource-changes'

// Activity log entry for a dashboard change to roles or channels. Holds IDs and names only, never member content.
export function resourceAuditEntry(change: Exclude<ResourceChange, { kind: 'moderation' }>): { eventType: string; details: Record<string, unknown> } {
  switch (change.kind) {
    case 'role-create': return { eventType: 'role.created', details: { name: change.name } }
    case 'role-edit': return { eventType: 'role.updated', details: { roleId: change.id, name: change.name, permissionsChanged: change.permissions !== null } }
    case 'role-position': return { eventType: 'role.moved', details: { roleId: change.id, position: change.position } }
    case 'role-member': return { eventType: change.grant ? 'role.granted' : 'role.removed', details: { roleId: change.id, targetId: change.userId } }
    case 'role-delete': return { eventType: 'role.deleted', details: { roleId: change.id } }
    case 'channel-create': return { eventType: 'channel.created', details: { name: change.name, type: change.type } }
    case 'channel-rename': return { eventType: 'channel.renamed', details: { channelId: change.id, name: change.name } }
    case 'channel-edit': return { eventType: 'channel.updated', details: { channelId: change.id, parentId: change.parentId, slowmode: change.slowmode } }
    case 'channel-position': return { eventType: 'channel.moved', details: { channelId: change.id, position: change.position } }
    case 'channel-override': return { eventType: 'channel.override', details: { channelId: change.id, roleId: change.roleId, bit: change.bit, mode: change.mode } }
    case 'channel-lock': return { eventType: change.locked ? 'channel.locked' : 'channel.unlocked', details: { channelId: change.id } }
    case 'channel-delete': return { eventType: 'channel.deleted', details: { channelId: change.id } }
  }
}

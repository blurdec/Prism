import 'server-only'
import type { DashboardConfig } from '@/lib/dashboard/config'
import { highestRole, memberGuildPermissions, roleList } from '@/lib/dashboard/role-hierarchy'
import { discordFetch, type DiscordBotConfig } from '@/lib/notifications/discord'
import { isRecord } from '@/lib/notifications/template'
import { isSnowflake } from '@/types/discord'
import { releaseRun, updateItem, type Run, type RunItem, type RunStatus } from './database'

// Storage used by a batch; injectable so tests can run without a database.
export type RunStore = { updateItem: typeof updateItem; releaseRun: typeof releaseRun }
const databaseStore: RunStore = { updateItem, releaseRun }
import { permissionBit, readOnlyDeny, type PermissionName, type Snapshot } from './plan'

export type SetupContext = { snapshot: Snapshot; botTopPosition: number; viewerOwner: boolean }

async function read(bot: DiscordBotConfig, path: string): Promise<unknown> {
  const response = await discordFetch(bot, path)
  if (!response.ok) { await response.body?.cancel().catch(() => {}); return null }
  return response.json()
}

// Everything the planner needs, read fresh from Discord with Prism's bot token.
export async function readSetupContext(bot: DiscordBotConfig, guildId: string, viewerId: string): Promise<SetupContext | null> {
  const base = '/guilds/' + guildId
  const [guild, roleRows, channelRows, viewer, member] = await Promise.all([
    read(bot, base), read(bot, base + '/roles'), read(bot, base + '/channels'),
    read(bot, base + '/members/' + viewerId), read(bot, base + '/members/' + bot.discordBotId),
  ])
  if (!isRecord(guild) || !Array.isArray(roleRows) || !Array.isArray(channelRows) || !isRecord(viewer) || !Array.isArray(viewer.roles)
    || !isRecord(member) || !Array.isArray(member.roles)) return null
  const roles = roleList(roleRows)
  const viewerBits = memberGuildPermissions(roles, viewerId, guild.owner_id, guildId, viewer.roles)
  const botBits = memberGuildPermissions(roles, bot.discordBotId, guild.owner_id, guildId, member.roles)
  return {
    snapshot: {
      features: Array.isArray(guild.features) ? guild.features.filter((item): item is string => typeof item === 'string') : [],
      roles: roles.map(({ id, name, position, managed }) => ({ id, name, position, managed })),
      channels: channelRows.flatMap(channel => isRecord(channel) && isSnowflake(channel.id) && typeof channel.name === 'string' && typeof channel.type === 'number'
        ? [{ id: channel.id, name: channel.name, type: channel.type, parentId: isSnowflake(channel.parent_id) ? channel.parent_id : null }] : []),
      shared: (viewerBits & botBits).toString(),
    },
    botTopPosition: highestRole(roles, member.roles)?.position ?? 0,
    viewerOwner: guild.owner_id === viewerId,
  }
}

export type BatchResult = { status: RunStatus; retryAfter: number | null; message: string | null }
type Deps = { bot: DiscordBotConfig; config: DashboardConfig; guildId: string; actorId: string; run: Run; deadline: number
  sleep?: (ms: number) => Promise<void>; context: SetupContext; store?: RunStore }

const wait = (ms: number) => new Promise<void>(resolve => setTimeout(resolve, ms))
const familyOf = (type: number) => (type === 2 || type === 13 ? 'voice' : type === 4 ? 'category' : 'text')

async function retryAfterOf(response: Response) {
  const body: unknown = await response.json().catch(() => null)
  const seconds = isRecord(body) && typeof body.retry_after === 'number' ? body.retry_after : Number(response.headers.get('retry-after'))
  return Number.isFinite(seconds) && seconds > 0 ? Math.min(seconds, 3_600) : 5
}

// Creates, verifies or skips the run's items in order until the time budget ends or something needs the user.
// Never deletes or renames existing channels or roles, and never grants Administrator.
export async function runBatch({ bot, config, guildId, actorId, run, deadline, sleep = wait, context, store = databaseStore }: Deps): Promise<BatchResult> {
  const { snapshot } = context
  const shared = BigInt(snapshot.shared)
  const ids = new Map<string, string>()
  const claimed = new Set<string>()
  let failures = 0
  const fail = async (key: string, error: string) => { failures++; await store.updateItem(config, run.id, key, { status: 'failed', error }) }
  for (const item of run.items) if (item.discordId && (item.status === 'done' || item.action === 'reuse')) { ids.set(item.key, item.discordId); claimed.add(item.discordId) }
  const reason = encodeURIComponent(`Prism Server setup ${run.id.slice(0, 8)} by Discord user ${actorId}`)
  const stop = async (status: RunStatus, message: string | null, retryAfter: number | null = null): Promise<BatchResult> => {
    await store.releaseRun(config, run.id, status)
    return { status, retryAfter, message }
  }

  for (const item of run.items) {
    if (item.status === 'done' || item.status === 'skipped') continue
    if (Date.now() > deadline) return stop('running', null)

    if (item.action === 'reuse') {
      const id = item.details.existingId ?? item.discordId
      const found = item.kind === 'role' ? snapshot.roles.find(role => role.id === id) : snapshot.channels.find(channel => channel.id === id)
      if (!id || !found) await fail(item.key, 'The existing item was removed. Review the plan again.')
      else { ids.set(item.key, id); await store.updateItem(config, run.id, item.key, { status: 'done', discordId: id, actualName: found.name }) }
      continue
    }

    const parentId = item.parentKey ? ids.get(item.parentKey) : null
    if (item.parentKey && !parentId) {
      await fail(item.key, 'Its category is not available.')
      continue
    }

    // A request that ended before the result was saved: adopt the item Discord already created.
    if (item.status === 'in_progress') {
      const adopted = item.kind === 'role'
        ? snapshot.roles.find(role => !claimed.has(role.id) && (role.name === item.plannedName || role.name === item.plainName))
        : snapshot.channels.find(channel => !claimed.has(channel.id) && familyOf(channel.type) === familyOf(item.details.discordType ?? 0)
          && channel.parentId === (parentId ?? null) && (channel.name === item.plannedName || channel.name === item.plainName))
      if (adopted) {
        ids.set(item.key, adopted.id)
        claimed.add(adopted.id)
        await store.updateItem(config, run.id, item.key, { status: 'done', discordId: adopted.id, actualName: adopted.name })
        continue
      }
    }

    let payload: Record<string, unknown>
    let path: string
    if (item.kind === 'role') {
      const mask = (item.details.permissions ?? []).reduce((value, name) => value | (permissionBit[name as PermissionName] ?? 0n), 0n) & ~permissionBit.ADMINISTRATOR
      if ((shared & permissionBit.MANAGE_ROLES) === 0n || (shared & mask) !== mask) {
        await store.updateItem(config, run.id, item.key, { status: 'failed', error: 'You and Prism need Manage Roles and every permission on this role.' })
        return stop('stopped', 'Permissions changed. Review the plan again.')
      }
      path = `/guilds/${guildId}/roles`
      payload = { name: item.plannedName, permissions: mask.toString(), mentionable: false, hoist: item.key === 'role:admin' || item.key === 'role:mod',
        ...(item.details.color && /^#[0-9a-f]{6}$/i.test(item.details.color) && { colors: { primary_color: Number.parseInt(item.details.color.slice(1), 16) } }) }
    } else {
      if ((shared & permissionBit.MANAGE_CHANNELS) === 0n) {
        await store.updateItem(config, run.id, item.key, { status: 'failed', error: 'You and Prism need Manage Channels.' })
        return stop('stopped', 'Permissions changed. Review the plan again.')
      }
      const overwrites = item.details.readOnly ? [
        { id: guildId, type: 0, allow: '0', deny: readOnlyDeny.toString() },
        { id: bot.discordBotId, type: 1, allow: (permissionBit.VIEW_CHANNEL | readOnlyDeny).toString(), deny: '0' },
        ...['role:admin', 'role:mod'].flatMap(key => ids.get(key) ? [{ id: ids.get(key)!, type: 0, allow: readOnlyDeny.toString(), deny: '0' }] : []),
      ] : undefined
      path = `/guilds/${guildId}/channels`
      payload = { name: item.plannedName, type: item.details.discordType ?? 0, ...(parentId && { parent_id: parentId }), ...(overwrites && { permission_overwrites: overwrites }) }
    }

    await store.updateItem(config, run.id, item.key, { status: 'in_progress' })
    let fellBack = false
    let response: Response | null = null
    for (let attempt = 0; attempt < 3; attempt++) {
      response = await discordFetch(bot, path, { method: 'POST', body: JSON.stringify(payload),
        headers: { 'Content-Type': 'application/json', 'X-Audit-Log-Reason': reason } }).catch(() => null)
      if (!response) break
      if (response.status === 429) {
        const seconds = await retryAfterOf(response)
        // Short waits are absorbed here; longer ones go back to the browser, which continues later.
        if (seconds <= 2 && Date.now() + seconds * 1_000 < deadline) { await sleep(seconds * 1_000); continue }
        await store.updateItem(config, run.id, item.key, { status: 'pending' })
        return stop('running', 'Discord asked Prism to slow down.', Math.ceil(seconds))
      }
      if (response.status === 400 && !fellBack && payload.name !== item.plainName) {
        await response.body?.cancel().catch(() => {})
        payload = { ...payload, name: item.plainName }
        fellBack = true
        continue
      }
      break
    }
    if (!response) {
      await store.updateItem(config, run.id, item.key, { status: 'in_progress', error: 'Discord did not answer. Continue to check and retry.' })
      return stop('stopped', 'Discord did not answer. Continue to check what was created.')
    }
    if (!response.ok) {
      await response.body?.cancel().catch(() => {})
      const denied = response.status === 403
      await fail(item.key, denied ? 'Discord denied this change. Check Prism’s permissions.' : `Discord rejected this item (${response.status}).`)
      if (denied || response.status >= 500) return stop('stopped', denied ? 'Discord denied a change. Check permissions, then continue or cancel.' : 'Discord had a problem. Continue to retry.')
      continue
    }
    const body: unknown = await response.json().catch(() => null)
    if (!isRecord(body) || !isSnowflake(body.id)) {
      await store.updateItem(config, run.id, item.key, { status: 'in_progress', error: 'Discord did not confirm the new item. Continue to check.' })
      return stop('stopped', 'Discord did not confirm an item. Continue to check what was created.')
    }
    ids.set(item.key, body.id)
    claimed.add(body.id)
    await store.updateItem(config, run.id, item.key, { status: 'done', discordId: body.id, actualName: typeof body.name === 'string' ? body.name : null,
      error: fellBack ? 'Discord refused the styled name, so the plain name was used.' : null })
  }
  return failures ? stop('stopped', `${failures} item${failures === 1 ? '' : 's'} could not be set up. Continue to retry or cancel the rest.`) : stop('completed', null)
}

export function changedNames(items: RunItem[]) {
  return items.filter(item => item.status === 'done' && item.action === 'create' && item.actualName && item.actualName !== item.plannedName)
}

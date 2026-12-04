import 'server-only'
import { discordFetch, type DiscordBotConfig } from '@/lib/notifications/discord'
import { isSnowflake } from '@/types/discord'
import { isRecord, type CommunitySettings } from './settings'

export type GuildCommand = { name: string; description: string }

// Prism's guild-scoped commands: /rank when Light is on, plus each Rays custom command.
export function desiredGuildCommands(settings: Pick<CommunitySettings, 'levels' | 'customCommands'>): GuildCommand[] {
  return [
    ...(settings.levels.enabled || settings.levels.voiceEnabled ? [{ name: 'rank', description: 'Show your Light level and rank in this server' }] : []),
    ...settings.customCommands.map(({ name, description }) => ({ name, description })),
  ]
}

// Makes the guild's Prism commands match the settings: creates, updates and removes only what differs,
// so saving twice makes no further changes.
export async function syncGuildCommands(bot: DiscordBotConfig, guildId: string, desired: GuildCommand[]) {
  const base = `/applications/${bot.discordBotId}/guilds/${guildId}/commands`
  const listed = await discordFetch(bot, base)
  if (!listed.ok) {
    await listed.body?.cancel().catch(() => {})
    return listed.status === 403 ? 'Prism needs the applications.commands scope in this server. Re-invite Prism, then save again.'
      : 'Discord did not return this server’s commands. Try again.'
  }
  const existing = ((await listed.json().catch(() => [])) as unknown[]).flatMap(item =>
    isRecord(item) && isSnowflake(item.id) && typeof item.name === 'string' && item.type === 1
      ? [{ id: item.id, name: item.name, description: typeof item.description === 'string' ? item.description : '' }] : [])
  const calls: Promise<Response>[] = []
  const write = (path: string, method: string, body?: unknown) => discordFetch(bot, path, {
    method, headers: body ? { 'Content-Type': 'application/json' } : undefined, body: body ? JSON.stringify(body) : undefined,
  })
  for (const command of desired) {
    const current = existing.find(item => item.name === command.name)
    if (!current) calls.push(write(base, 'POST', { type: 1, name: command.name, description: command.description, contexts: [0] }))
    else if (current.description !== command.description) calls.push(write(`${base}/${current.id}`, 'PATCH', { description: command.description }))
  }
  for (const item of existing) if (!desired.some(command => command.name === item.name)) calls.push(write(`${base}/${item.id}`, 'DELETE'))
  const results = await Promise.allSettled(calls)
  let failed = 0
  for (const result of results) {
    if (result.status === 'rejected') { failed++; continue }
    if (!result.value.ok) failed++
    await result.value.body?.cancel().catch(() => {})
  }
  return failed ? `Discord rejected ${failed} of ${calls.length} command changes. Save again to retry.` : null
}

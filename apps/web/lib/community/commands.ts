import 'server-only'
import { withDiscordRetry } from '@/lib/discord/read-cache'
import { discordFetch, type DiscordBotConfig } from '@/lib/notifications/discord'
import { isSnowflake } from '@/types/discord'
import { isRecord, type CommunitySettings } from './settings'
import { commandShape, toolCommands, type GuildCommand } from './tools'
import { moderationCommands } from '@/lib/safety/mod-commands'
import { musicCommand, ttsCommand } from '@/lib/music/commands'
import { focusCommand, goalCommand, spectrumCommand, statsCommand } from './activity-commands'
import { cardsCommand } from '@/lib/cards/discord'
import { toShortCommands } from '@/lib/discord/short-commands'
import { ticketCommand } from './tickets'
import { partnerCommand } from './partners'
import { birthdayCommand, timedRoleCommand } from './birthdays'

export type { GuildCommand } from './tools'
export type CommandSettings = Pick<CommunitySettings, 'levels' | 'customCommands' | 'shards' | 'profiles' | 'chambers' | 'reminders' | 'modCommands' | 'musicEnabled' | 'tickets' | 'partners' | 'birthdays' | 'timedRoles'>

// Prism's guild-scoped commands for the modules that are turned on, registered under their short names
// (/play, /daily, /warns, /voice ...; see lib/discord/short-commands.ts).
export function desiredGuildCommands(settings: CommandSettings): GuildCommand[] {
  return toShortCommands([
    ...(settings.levels.enabled || settings.levels.voiceEnabled ? [
      { name: 'rank', description: 'Show your Light level and rank in this server' },
      { name: 'levels', description: 'Show the top 10 Light levels in this server' },
    ] : []),
    ...settings.customCommands.map(({ name, description }) => ({ name, description })),
    ...toolCommands(settings),
    ...(settings.shards.enabled ? [cardsCommand] : []),
    ...(settings.modCommands.enabled ? moderationCommands : []),
    // /setup builds the music rooms and panel; Manage Channels (16) only.
    ...(settings.musicEnabled ? [musicCommand, { name: 'setup', description: 'Create the Prism Music rooms and publish the music panel', default_member_permissions: '16' }, ttsCommand] : []),
    ...(settings.tickets.enabled ? [ticketCommand] : []),
    // Spectrum and server goals read chat, voice, Shards games and music: offered once any of them is on.
    ...(settings.levels.enabled || settings.levels.voiceEnabled || settings.shards.enabled || settings.musicEnabled ? [spectrumCommand, statsCommand, goalCommand] : []),
    ...(settings.musicEnabled ? [focusCommand] : []),
    // Staff only: Discord shows /partner to Manage Server by default; the staff role is checked when it runs.
    ...(settings.partners.enabled ? [{ ...partnerCommand, default_member_permissions: '32' }] : []),
    ...(settings.birthdays.enabled ? [birthdayCommand] : []),
    // Manage Roles (268435456) only; the role position is checked when it runs.
    ...(settings.timedRoles.enabled ? [{ ...timedRoleCommand, default_member_permissions: '268435456' }] : []),
  ])
}

// Makes the guild's Prism commands match the settings: creates, updates and removes only what differs,
// so saving twice makes no further changes.
export async function syncGuildCommands(bot: DiscordBotConfig, guildId: string, desired: GuildCommand[], existingRows?: unknown[]) {
  const base = `/applications/${bot.discordBotId}/guilds/${guildId}/commands`
  let rows = existingRows
  if (!rows) {
    const listed = await discordFetch(bot, base)
    if (!listed.ok) {
      await listed.body?.cancel().catch(() => {})
      return listed.status === 403 ? 'Prism needs the applications.commands scope in this server. Re-invite Prism, then save again.'
        : 'Discord did not return this server’s commands. Try again.'
    }
    const value: unknown = await listed.json().catch(() => null)
    if (!Array.isArray(value)) return 'Discord did not return this server’s commands. Try again.'
    rows = value
  }
  const existing = rows.flatMap(item =>
    isRecord(item) && isSnowflake(item.id) && typeof item.name === 'string' && item.type === 1
      ? [{ id: item.id, name: item.name, shape: commandShape(item) }] : [])
  const calls: (() => Promise<Response>)[] = []
  const write = (path: string, method: string, body?: unknown) => () => withDiscordRetry(() => discordFetch(bot, path, {
    method, headers: body ? { 'Content-Type': 'application/json' } : undefined, body: body ? JSON.stringify(body) : undefined,
  }), { maxWaitMs: 3000 })
  for (const command of desired) {
    const current = existing.find(item => item.name === command.name)
    const definition = { description: command.description, options: command.options ?? [],
      ...(command.default_member_permissions ? { default_member_permissions: command.default_member_permissions } : {}) }
    if (!current) calls.push(write(base, 'POST', { type: 1, name: command.name, ...definition, contexts: [0] }))
    else if (current.shape !== commandShape(definition)) calls.push(write(`${base}/${current.id}`, 'PATCH', definition))
  }
  if (!existingRows) for (const item of existing) if (item.name !== 'setup' && !desired.some(command => command.name === item.name)) calls.push(write(`${base}/${item.id}`, 'DELETE'))
  // A fresh module can add more commands than Discord accepts in one burst.
  // A create by command name is an upsert. Do not replay successful writes.
  let failed = 0
  for (let i = 0; i < calls.length; i += 4) {
    const results = await Promise.allSettled(calls.slice(i, i + 4).map(send => send()))
    for (const result of results) {
      if (result.status === 'rejected') { failed++; continue }
      if (!result.value.ok) failed++
      await result.value.body?.cancel().catch(() => {})
    }
  }
  return failed ? `Discord rejected ${failed} of ${calls.length} command changes. Save again to retry.` : null
}

// Every command the settings call for, so a command added in a release (or a module turned on before its
// command existed) appears without the admin saving the dashboard again.
const workflowCommands = (settings: CommandSettings) => desiredGuildCommands(settings)

export function workflowNeedsSync(existing: unknown[], settings: CommandSettings) {
  return workflowCommands(settings).some(command => !existing.some(item =>
    isRecord(item) && item.type === 1 && item.name === command.name && commandShape(item) === commandShape(command)))
}

export function refreshWorkflowCommands(bot: DiscordBotConfig, guildId: string, settings: CommandSettings, existingRows: unknown[]) {
  return syncGuildCommands(bot, guildId, workflowCommands(settings), existingRows)
}

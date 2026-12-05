import type { GuildCommand } from '../community/tools'

// Members type short, top-level commands, as on other popular bots: /play, /skip, /daily, /balance, /warns, /status.
// Inside Prism the handlers keep their original names (/music play, /shards daily, /warnings ...), so this file is the
// only place that knows both: commands are registered under the short names, and each incoming interaction is
// rewritten back to the internal form before anything else reads it.

/** Groups whose subcommands become top-level commands: /music play → /play. */
const flattened: Record<string, string> = {
  play: 'music', queue: 'music', skip: 'music', pause: 'music', resume: 'music', stop: 'music',
  shuffle: 'music', clear: 'music', remove: 'music', volume: 'music', join: 'music', leave: 'music',
  balance: 'shards', daily: 'shards', work: 'shards', coinflip: 'shards', dice: 'shards', slots: 'shards', blackjack: 'shards',
  pay: 'shards', leaderboard: 'shards', history: 'shards',
}
/** Plain renames, short name → internal name. */
const renamed: Record<string, string> = { status: 'prism-status', warns: 'warnings', voice: 'chamber' }
const shortName = Object.fromEntries(Object.entries(renamed).map(([short, internal]) => [internal, short]))
const flattenedGroups = new Set(Object.values(flattened))

/** Every short name Prism registers; custom commands may not use them. */
export const shortCommandNames = [...Object.keys(flattened), ...Object.keys(renamed)]

/** Turns Prism's internal command list into the short names Discord shows. */
export function toShortCommands(commands: GuildCommand[]): GuildCommand[] {
  return commands.flatMap(command => {
    if (flattenedGroups.has(command.name)) {
      return (command.options ?? []).filter(option => option.type === 1 && flattened[option.name] === command.name).map(option => ({
        name: option.name, description: option.description, options: option.options ?? [],
        ...(command.default_member_permissions ? { default_member_permissions: command.default_member_permissions } : {}),
      }))
    }
    return [{ ...command, name: shortName[command.name] ?? command.name }]
  })
}

/** Rewrites a short slash command interaction into the internal form, in place of the parsed JSON body. */
export function expandShortCommand(payload: unknown): unknown {
  if (typeof payload !== 'object' || payload === null || (payload as { type?: unknown }).type !== 2) return payload
  const data = (payload as { data?: unknown }).data
  if (typeof data !== 'object' || data === null) return payload
  const { name, type, options } = data as { name?: unknown; type?: unknown; options?: unknown }
  if (type !== 1 || typeof name !== 'string') return payload
  const group = Object.hasOwn(flattened, name) ? flattened[name] : undefined
  if (group) {
    return { ...payload, data: { ...data, name: group, options: [{ type: 1, name, options: Array.isArray(options) ? options : [] }] } }
  }
  const internal = Object.hasOwn(renamed, name) ? renamed[name] : undefined
  return internal ? { ...payload, data: { ...data, name: internal } } : payload
}

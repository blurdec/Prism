// Prints every slash command Prism registers with every module on, and every command in the Commands guide.
import { commands } from '../../components/commands/catalog'
import { desiredGuildCommands } from '../../lib/community/commands'
import { readCommunity } from '../../lib/community/settings'

const on = readCommunity({ musicEnabled: true, modCommands: { enabled: true } })
const settings = { ...on, levels: { ...on.levels, enabled: true }, shards: { ...on.shards, enabled: true }, tickets: { ...on.tickets, enabled: true },
  profiles: { ...on.profiles, enabled: true }, chambers: { ...on.chambers, enabled: true }, reminders: { ...on.reminders, enabled: true } } as typeof on
const registered = desiredGuildCommands(settings).flatMap(command => {
  const subs = (command.options ?? []).filter((option: { type: number }) => option.type === 1) as { name: string }[]
  return subs.length ? subs.map(sub => `/${command.name} ${sub.name}`) : [`/${command.name}`]
})
console.log(JSON.stringify({ registered: registered.sort(), guide: commands.map(command => command.name).sort() }))

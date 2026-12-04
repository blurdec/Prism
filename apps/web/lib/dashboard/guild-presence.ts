import 'server-only'
import { discordRead, type DiscordBotConfig } from '@/lib/notifications/discord'
import { isRecord } from '@/lib/notifications/template'
import type { DashboardGuild } from '@/types/dashboard'
import { isSnowflake } from '@/types/discord'

const pageSize = 200
const maxPages = 3

export async function prioritizeInstalledGuilds(bot: DiscordBotConfig, guilds: DashboardGuild[]) {
  if (!guilds.length) return guilds
  const remaining = new Set(guilds.map(guild => guild.id))
  let exhausted = false

  try {
    const [account, firstPage] = await Promise.all([
      discordRead(bot, '/users/@me'),
      discordRead(bot, '/users/@me/guilds?limit=' + pageSize),
    ])
    if (!isRecord(account) || account.id !== bot.discordBotId || account.bot !== true) return guilds

    let page = firstPage
    let after = '0'
    for (let number = 1; number <= maxPages; number++) {
      if (!Array.isArray(page) || page.length > pageSize) break
      const ids = page.flatMap(item => isRecord(item) && isSnowflake(item.id) ? [item.id] : [])
      if (ids.length !== page.length || new Set(ids).size !== ids.length
        || ids.some(id => BigInt(id) <= BigInt(after))) break
      for (const id of ids) remaining.delete(id)
      exhausted = page.length < pageSize
      if (exhausted || !remaining.size || number === maxPages) break
      after = ids.reduce((max, id) => BigInt(id) > BigInt(max) ? id : max, after)
      page = await discordRead(bot, '/users/@me/guilds?limit=' + pageSize + '&after=' + after)
    }
  } catch {
    // Keep positive matches already verified. An incomplete list cannot establish absence.
  }

  const installed: DashboardGuild[] = []
  const rest: DashboardGuild[] = []
  for (const guild of guilds) {
    if (!remaining.has(guild.id)) installed.push({ ...guild, botPresence: 'installed' })
    else rest.push(exhausted ? { ...guild, botPresence: 'not-installed' } : guild)
  }
  return [...installed, ...rest]
}

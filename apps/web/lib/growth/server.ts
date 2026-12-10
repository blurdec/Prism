import 'server-only'
import type { DashboardConfig } from '@/lib/dashboard/config'
import { database } from '@/lib/dashboard/database'
import { voteBonusHours, type TopggVote } from './sources'

const missingTable = (error: unknown) => typeof error === 'object' && error !== null && (error as { code?: unknown }).code === '42P01'

export async function recordInstall(config: DashboardConfig, guildId: string, source: string, userId: string | null) {
  await database(config)`insert into prism.install_sources (guild_id, source, installed_by) values (${guildId}, ${source}, ${userId})
    on conflict (guild_id) do nothing`
}

/** Servers added per source over the last `days` days, most first. */
export async function installsBySource(config: DashboardConfig, days = 30) {
  return database(config)<{ source: string; servers: number }[]>`select source, count(*)::int as servers from prism.install_sources
    where installed_at > now() - ${days}::int * interval '1 day' group by source order by servers desc, source limit 50`
    .catch(error => { if (missingTable(error)) return []; throw error })
}

export async function recordVote(config: DashboardConfig, vote: TopggVote) {
  await database(config)`insert into prism_community.bot_votes (user_id, voted_at, weekend) values (${vote.userId}, now(), ${vote.weekend})
    on conflict (user_id) do update set voted_at = now(), weekend = excluded.weekend`
}

export async function votedRecently(config: DashboardConfig, userId: string) {
  const rows = await database(config)<{ ok: boolean }[]>`select true as ok from prism_community.bot_votes
    where user_id = ${userId} and voted_at > now() - ${voteBonusHours}::int * interval '1 hour'`
    .catch(error => { if (missingTable(error)) return []; throw error })
  return rows.length > 0
}

import type { RaidProtection } from './settings'

const discordEpoch = 1_420_070_400_000n
const dayMs = 86_400_000

export type RiskFactor = 'account-under-1-day' | 'account-below-minimum' | 'default-avatar' | 'join-burst' | 'join-spike'
export type JoinRisk = { score: number; factors: RiskFactor[]; burst: boolean }

export function snowflakeTime(id: string) {
  return Number((BigInt(id) >> 22n) + discordEpoch)
}

export function hasCustomAvatar(avatarUrl: string) {
  return !avatarUrl.startsWith('https://cdn.discordapp.com/embed/avatars/')
}

// Scores only signals Discord gives every bot: account age from the snowflake, whether the account
// uses a default avatar, and how many joins the relay recorded in the configured window.
export function scoreJoin(input: { userId: string; avatarUrl: string; recentJoins: number; now?: number },
  settings: Pick<RaidProtection, 'minAccountAgeDays' | 'burstJoins'>): JoinRisk {
  const now = input.now ?? Date.now()
  const ageDays = (now - snowflakeTime(input.userId)) / dayMs
  const factors: RiskFactor[] = []
  let score = 0
  if (settings.minAccountAgeDays > 0) {
    if (ageDays < 1) { score += 50; factors.push('account-under-1-day') }
    else if (ageDays < settings.minAccountAgeDays) { score += 35; factors.push('account-below-minimum') }
  }
  if (!hasCustomAvatar(input.avatarUrl)) { score += 20; factors.push('default-avatar') }
  const burst = input.recentJoins >= settings.burstJoins
  if (burst) { score += 40; factors.push('join-burst') }
  else if (input.recentJoins >= Math.ceil(settings.burstJoins / 2)) { score += 20; factors.push('join-spike') }
  return { score: Math.min(score, 100), factors, burst }
}

export const riskFactorLabels: Record<RiskFactor, string> = {
  'account-under-1-day': 'Account created less than a day ago',
  'account-below-minimum': 'Account younger than the minimum age',
  'default-avatar': 'Default Discord avatar',
  'join-burst': 'Joined during a join burst',
  'join-spike': 'Joined during elevated join activity',
}

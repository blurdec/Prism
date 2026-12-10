// Install sources (the ?ref= on /invite) and top.gg votes. Pure helpers; the database code is in server.ts.

export const sourceCookie = 'prism-invite-ref'

/** A short lowercase label such as "topgg", "tiktok" or "partner-abc". Anything else reads as null. */
export function readSource(value: string | null | undefined) {
  const source = value?.trim().toLowerCase()
  return source && /^[a-z0-9-]{1,32}$/.test(source) ? source : null
}

/** top.gg sends its webhook with the Authorization header set to the secret chosen on its site. */
export type TopggVote = { userId: string; weekend: boolean; test: boolean }
export function readTopggVote(body: unknown, botId: string | undefined): TopggVote | null {
  if (!body || typeof body !== 'object') return null
  const { bot, user, type, isWeekend } = body as Record<string, unknown>
  if (typeof user !== 'string' || !/^\d{17,20}$/.test(user) || (type !== 'upvote' && type !== 'test')) return null
  if (botId && bot !== botId) return null
  return { userId: user, weekend: isWeekend === true, test: type === 'test' }
}

export const voteBonusHours = 12
/** /shards daily pays 50% more within 12 hours of a top.gg vote. */
export const voteBonus = (amount: number) => Math.floor(amount * 1.5)

/** Discord's app verification: apply from 76 servers; an unverified app cannot join more than 100. */
export function verificationStage(servers: number) {
  if (servers >= 100) return 'cap' as const
  if (servers >= 76) return 'apply' as const
  if (servers >= 60) return 'soon' as const
  return 'early' as const
}

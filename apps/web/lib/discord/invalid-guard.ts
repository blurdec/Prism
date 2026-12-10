// Discord's Cloudflare layer bans an IP for about an hour after 10,000 invalid requests (401, 403, 429) in
// 10 minutes. Each Prism server process counts its own invalid answers and, past a much lower budget, stops
// calling Discord until the window clears: a paused process is better than a banned one.

export const invalidBudget = 2_000
const windowMs = 10 * 60_000

export function createInvalidGuard(now: () => number = Date.now, budget = invalidBudget) {
  let started = now()
  let count = 0
  const roll = () => {
    if (now() - started >= windowMs) {
      started = now()
      count = 0
    }
  }
  return {
    blocked() {
      roll()
      return count >= budget
    },
    record(status: number) {
      roll()
      if (status === 401 || status === 403 || status === 429) count++
    },
  }
}

export const invalidGuard = createInvalidGuard()

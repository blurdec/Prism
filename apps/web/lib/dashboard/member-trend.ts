export type MemberTrend =
  | { state: 'needs-setup' }
  | { state: 'cant-check' }
  | { state: 'no-events' }
  | { state: 'ready'; joined: number; left: number }

/**
 * Joins and departures for the last 7 UTC days. Rows come from prism_greetings.member_activity,
 * whose (guild_id, event_key) primary key drops relay retries and duplicate events before they are counted.
 */
export function memberTrend(relayConfigured: boolean, history: { joined: number; left: number }[] | null): MemberTrend {
  if (!relayConfigured) return { state: 'needs-setup' }
  if (!history) return { state: 'cant-check' }
  if (!history.length) return { state: 'no-events' }
  return history.reduce<MemberTrend & { state: 'ready' }>((total, row) =>
    ({ state: 'ready', joined: total.joined + row.joined, left: total.left + row.left }), { state: 'ready', joined: 0, left: 0 })
}

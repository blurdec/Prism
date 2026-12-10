import type postgres from 'postgres'

// Counts toward Spectrum and server goals (prism_community.activity_daily, one row per member, Bangkok day and kind),
// the same table the website writes for messages, voice minutes and /play. The worker adds songs typed in the music
// room and focus minutes. Errors are left to the caller: counting never blocks music or the timer.
export async function countActivity(sql: postgres.Sql, guildId: string, kind: 'music' | 'focus', userIds: string[], amount = 1) {
  if (!userIds.length || amount <= 0) return
  await sql`
    insert into prism_community.activity_daily as a (guild_id, user_id, day, kind, amount)
    select g.guild_id, member.user_id, (now() at time zone 'Asia/Bangkok')::date, ${kind}, ${Math.round(amount)}
    from prism.guilds g cross join jsonb_array_elements_text(${sql.json(userIds)}::jsonb) as member(user_id)
    where g.guild_id = ${guildId}
    on conflict (guild_id, user_id, day, kind) do update set amount = a.amount + excluded.amount
  `
}

export type FocusPlan = { focus: number; rest: number; rounds: number }

/** What Prism says at each step of the timer. */
export function focusLine(step: { phase: 'focus' | 'break' | 'done'; round: number; plan: FocusPlan; total?: number }, locale: 'th' | 'en') {
  const { plan, round } = step
  if (locale === 'en') {
    if (step.phase === 'focus') return `Focus round ${round} of ${plan.rounds}. ${plan.focus} minutes. You've got this.`
    if (step.phase === 'break') return `Time's up. Take a ${plan.rest} minute break.`
    return `All ${plan.rounds} rounds done. Great work, ${step.total ?? 0} minutes of focus.`
  }
  if (step.phase === 'focus') return `เริ่มโฟกัสรอบที่ ${round} จาก ${plan.rounds} รอบ ${plan.focus} นาที สู้ ๆ นะ`
  if (step.phase === 'break') return `หมดเวลาโฟกัสแล้ว พักได้ ${plan.rest} นาที`
  return `ครบ ${plan.rounds} รอบแล้ว เก่งมาก วันนี้โฟกัสไปทั้งหมด ${step.total ?? 0} นาที`
}

'use client'

import { useState, type FormEvent } from 'react'
import { toolLimits, type ShardSettings } from '@/lib/community/settings'
import { LoadState, Notice, NumberField, SaveButton, Stats, TextField, Toggle, dateFormat, errorText, newRequestId, number, send, useDashboardData, useModuleSave, type Result, EmptyState } from './form-kit'
import { MemberPicker } from './member-picker'

type Transaction = { id: string; userId: string | null; type: string; amount: string; balanceAfter: string | null; actorId: string | null; createdAt: string }
type Loaded = {
  settings: ShardSettings; databaseAvailable: boolean; access: 'admin' | 'manager'
  board: { top: { rank: number; balance: string }[]; members: number; total: string }
  history: { transactions: Transaction[]; total: number; page: number; pages: number }
}

const endpoint = '/api/dashboard/shards'
const typeLabels: Record<string, string> = { daily: 'Daily', work: 'Work', coinflip: 'Coin flip', dice: 'Dice', adjust: 'Adjusted by staff', card_draw: 'Card draw' }

export function ShardsPanel({ guildId }: { guildId: string }) {
  const [reload, setReload] = useState(0)
  const [page, setPage] = useState(1)
  const [filter, setFilter] = useState('')
  const query = new URLSearchParams({ guildId, page: String(page), ...(/^\d{17,20}$/.test(filter) ? { userId: filter } : {}) })
  const { data, setData, error } = useDashboardData<Loaded>(`${endpoint}?${query}`, reload)
  const [draft, setDraft] = useState<ShardSettings | null>(null)
  const saver = useModuleSave<ShardSettings>(endpoint, guildId, 'shards', settings => { if (data) setData({ ...data, settings }); setDraft(null) })
  const [adjust, setAdjust] = useState({ userId: '', amount: 100, reason: '', requestId: '' })
  const [adjustResult, setAdjustResult] = useState<Result>(null)
  const [adjusting, setAdjusting] = useState(false)

  if (!data) return <LoadState error={error} retry={() => setReload(value => value + 1)} />
  const settings = draft ?? data.settings
  const update = (value: Partial<ShardSettings>) => { saver.setResult(null); setDraft({ ...settings, ...value }) }

  async function submitAdjust(event: FormEvent) {
    event.preventDefault()
    if (adjusting) return
    const requestId = adjust.requestId || newRequestId()
    setAdjust({ ...adjust, requestId })
    setAdjusting(true)
    setAdjustResult(null)
    try {
      const body = await send<{ balance: number; duplicate: boolean }>(endpoint, 'POST', guildId, { userId: adjust.userId.trim(), amount: adjust.amount, reason: adjust.reason, requestId })
      setAdjustResult({ tone: 'ok', text: `${body.duplicate ? 'Already applied.' : 'Done.'} New balance: ${number.format(body.balance)} Shards.` })
      setAdjust({ userId: '', amount: 100, reason: '', requestId: '' })
      setReload(value => value + 1)
    } catch (cause) {
      setAdjustResult({ tone: 'error', text: errorText(cause, 'Could not confirm the change. Retry to apply it once.') })
    } finally {
      setAdjusting(false)
    }
  }

  return <div className="min-w-0 space-y-6">
    {!data.databaseAvailable && <Notice tone="warn">The Shards database is unavailable. Changes cannot be saved right now.</Notice>}
    <form onSubmit={event => { event.preventDefault(); void saver.save(settings) }} className="grid max-w-2xl gap-4">
      <Toggle label="Turn on Shards" checked={settings.enabled} onChange={enabled => update({ enabled })}
        hint="Adds /balance, /daily, /work and, if allowed, /coinflip and /dice." />
      <NumberField label="Daily reward" value={settings.dailyAmount} range={toolLimits.shardAmount} suffix="Shards" hint="Claimable once per day; resets at midnight Bangkok time." onChange={dailyAmount => update({ dailyAmount })} />
      <div className="grid gap-4 sm:grid-cols-2">
        <NumberField label="Work pays at least" value={settings.workMin} range={toolLimits.shardAmount} suffix="Shards" onChange={workMin => update({ workMin })} />
        <NumberField label="Work pays at most" value={settings.workMax} range={toolLimits.shardAmount} suffix="Shards" onChange={workMax => update({ workMax })} />
      </div>
      <NumberField label="Work cooldown" value={settings.workCooldownMinutes} range={toolLimits.workCooldownMinutes} suffix="minutes" onChange={workCooldownMinutes => update({ workCooldownMinutes })} />
      <Toggle label="Allow games (coin flip and dice)" checked={settings.games} onChange={games => update({ games })}
        hint="Coin flip doubles the bet or loses it. Dice pays five times the bet for a correct guess (1 in 6)." />
      {settings.games && <NumberField label="Highest bet" value={settings.maxBet} range={toolLimits.maxBet} suffix="Shards" onChange={maxBet => update({ maxBet })} />}
      {saver.result && <Notice tone={saver.result.tone}>{saver.result.text}</Notice>}
      <SaveButton busy={saver.busy} disabled={!data.databaseAvailable} />
    </form>

    <section className="grid gap-3" aria-labelledby="shards-board">
      <h3 id="shards-board" className="text-base font-semibold">Leaderboard</h3>
      <p className="muted text-sm">Ranks show balances only, without names or IDs.</p>
      {data.board.members === 0 ? <p className="muted text-sm">No member has Shards yet.</p> : <>
        <Stats items={[['Members with Shards', data.board.members], ['Shards in circulation', Number(data.board.total)]]} />
        <ol className="divide-y divide-white/10 rounded-lg border border-white/10">
          {data.board.top.map(row => <li key={row.rank} className="flex justify-between gap-2 px-3 py-2 text-sm"><span>#{row.rank}</span><span>{number.format(Number(row.balance))} Shards</span></li>)}
        </ol>
      </>}
    </section>

    <form onSubmit={submitAdjust} className="grid max-w-2xl gap-3 rounded-xl border border-white/10 p-4" aria-labelledby="shards-adjust">
      <h3 id="shards-adjust" className="text-base font-semibold">Give or remove Shards</h3>
      <MemberPicker guildId={guildId} module="shards" label="Member" required value={adjust.userId}
        onChange={userId => setAdjust(current => ({ ...current, userId, requestId: '' }))} />
      <NumberField label="Amount" value={adjust.amount} range={toolLimits.adjust} suffix="Shards" hint="Use a negative number, such as -50, to take Shards away." onChange={amount => setAdjust({ ...adjust, amount, requestId: '' })} />
      <TextField label="Reason" example="Event prize, 12 Dec" hint="Stored in the activity log." value={adjust.reason} max={toolLimits.reason} onChange={reason => setAdjust({ ...adjust, reason, requestId: '' })} />
      {adjustResult && <Notice tone={adjustResult.tone}>{adjustResult.text}</Notice>}
      <SaveButton busy={adjusting} label="Apply" disabled={!data.databaseAvailable || adjust.amount === 0} />
    </form>

    <section className="grid gap-3" aria-labelledby="shards-history">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <h3 id="shards-history" className="text-base font-semibold">History</h3>
        <MemberPicker guildId={guildId} module="shards" label="Filter by member" placeholder="Any member" className="w-full sm:w-72" value={filter}
          onChange={userId => { setFilter(userId); setPage(1) }} />
      </div>
      {data.history.transactions.length === 0 ? <EmptyState title="No transactions yet" reason="No member has earned or spent Shards here so far." action="Members earn Shards with /daily and /work once the economy is on." /> :
        <ul className="divide-y divide-white/10 rounded-lg border border-white/10">
          {data.history.transactions.map(row => <li key={row.id} className="grid gap-1 px-3 py-2 text-sm sm:grid-cols-[1fr_auto]">
            <span className="min-w-0 break-words">{typeLabels[row.type] ?? row.type} · <span className="font-mono text-xs">{row.userId}</span>
              <span className="muted block text-xs">{dateFormat.format(new Date(row.createdAt))}{row.actorId && row.actorId !== row.userId ? ` · by ${row.actorId}` : ''}</span></span>
            <span className={Number(row.amount) >= 0 ? 'text-emerald-200' : 'text-rose-200'}>{Number(row.amount) >= 0 ? '+' : ''}{number.format(Number(row.amount))}
              {row.balanceAfter !== null && <span className="muted"> → {number.format(Number(row.balanceAfter))}</span>}</span>
          </li>)}
        </ul>}
      {data.history.pages > 1 && <div className="flex items-center gap-2">
        <button type="button" className="button min-h-11" disabled={page <= 1} onClick={() => setPage(page - 1)}>Previous</button>
        <span className="muted text-sm">Page {data.history.page} of {data.history.pages}</span>
        <button type="button" className="button min-h-11" disabled={page >= data.history.pages} onClick={() => setPage(page + 1)}>Next</button>
      </div>}
    </section>
  </div>
}

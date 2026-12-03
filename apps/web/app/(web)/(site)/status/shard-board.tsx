'use client'

import { Radio, Search } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { shardForServer, type ShardReport } from '@/lib/status/shards'

const updatedTime = new Intl.DateTimeFormat('en', {
  dateStyle: 'medium', timeStyle: 'short', timeZone: 'Asia/Bangkok',
})

export function ShardBoard({ report, failed }: { report?: ShardReport; failed: boolean }) {
  const [value, setValue] = useState('')
  const [submittedId, setSubmittedId] = useState<string | null>(null)
  const snapshot = report?.mode === 'live' || report?.mode === 'stale' ? report : null
  const fresh = report?.mode === 'live' && !failed
  const result = fresh && submittedId !== null ? shardForServer(submittedId, report.shardCount) : null
  const selected = snapshot?.shards.find(shard => shard.id === result)

  function findShard(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setSubmittedId(value)
  }

  return (
    <section aria-labelledby="gateway-shards" className="panel mt-9 border-indigo-400/25 bg-linear-to-br from-indigo-400/10 via-transparent to-cyan-400/5">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="flex items-start gap-3">
          <Radio size={22} aria-hidden className="mt-1 shrink-0 text-indigo-200" />
          <div>
            <h2 id="gateway-shards" className="text-2xl font-semibold">Discord Gateway shards</h2>
            <p className="muted mt-2 text-sm">Connection state, heartbeat latency, and available servers.</p>
          </div>
        </div>
        {snapshot && <p className="rounded-lg border border-white/10 bg-black/25 px-3 py-2 text-sm">
          {fresh ? `${snapshot.shards.filter(shard => shard.connected).length} / ${snapshot.shardCount} connected` : 'Last report · stale'}
        </p>}
      </div>

      {!snapshot && <p className="muted mt-5 text-sm" role="status">
        {failed || report?.mode === 'unavailable' ? 'Shard monitoring is temporarily unavailable.'
          : report?.mode === 'unconfigured' ? 'Shard monitoring is not configured yet.'
            : 'Waiting for a Discord Gateway report.'}
      </p>}

      {snapshot && <>
        {fresh && <form onSubmit={findShard} className="mt-5">
          <label htmlFor="shard-server-id" className="block text-sm font-semibold">Find your server’s shard</label>
          <div className="mt-2 flex flex-wrap items-center gap-2">
            <input id="shard-server-id" className="field min-w-0 grow sm:max-w-xs" inputMode="numeric" autoComplete="off"
              placeholder="Discord server ID" value={value} maxLength={24}
              onChange={event => { setValue(event.target.value); setSubmittedId(null) }} />
            <button className="button" type="submit"><Search size={16} aria-hidden />Find shard</button>
          </div>
          <p className="mt-2 text-sm text-indigo-100" role="status">
            {submittedId !== null && (result === null ? 'Enter a valid Discord server ID.'
              : selected ? `Shard ${result} · ${selected.connected ? 'Connected' : 'Disconnected'}`
                : `Shard ${result} · No report received`)}
          </p>
        </form>}
        <ul className="mt-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {snapshot.shards.map(shard => (
            <li key={shard.id} className={`rounded-xl border bg-black/25 p-4 ${result === shard.id ? 'border-cyan-300/80' : 'border-white/10'}`}>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="font-semibold">Shard {shard.id}</h3>
                <span className={`text-sm ${!fresh ? 'muted' : shard.connected ? 'text-emerald-200' : 'text-rose-200'}`}>
                  {fresh ? shard.connected ? 'Connected' : 'Disconnected' : 'Stale'}
                </span>
              </div>
              {fresh && <dl className="mt-3 grid grid-cols-2 gap-2 text-sm">
                <div><dt className="muted">Latency</dt><dd>{shard.latencyMs === null ? '—' : `${shard.latencyMs} ms`}</dd></div>
                <div><dt className="muted">Available servers</dt><dd>{shard.servers.toLocaleString('en')}</dd></div>
              </dl>}
            </li>
          ))}
        </ul>
        <p className="muted mt-4 text-sm">Last report <time dateTime={snapshot.checkedAt}>{updatedTime.format(new Date(snapshot.checkedAt))}</time> (Bangkok time)</p>
      </>}
    </section>
  )
}

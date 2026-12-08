'use client'

import { Search } from 'lucide-react'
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
    <section aria-labelledby="gateway-shards" className="panel" style={{ marginTop: 14 }}>
      <div className="sum" style={{ paddingBottom: 14 }}>
        <div><h3 id="gateway-shards">Discord Gateway shards</h3><p className="note" style={{ fontSize: 14, color: 'var(--dim)', margin: 0 }}>Connection state, heartbeat latency, and available servers.</p></div>
        {snapshot && <span className={`chip ${fresh ? 'ok' : 'mu'}`}><i />{fresh ? `${snapshot.shards.filter(shard => shard.connected).length} / ${snapshot.shardCount} connected` : 'Last report · stale'}</span>}
      </div>
      {!snapshot && <p className="note" style={{ padding: '0 24px 24px', margin: 0 }} role="status">
        {failed || report?.mode === 'unavailable' ? 'Shard monitoring is temporarily unavailable.'
          : report?.mode === 'unconfigured' ? 'Shard monitoring is not configured yet.'
            : 'Waiting for a Discord Gateway report.'}
      </p>}
      {snapshot && <>
        {fresh && <form onSubmit={findShard} style={{ padding: '0 24px 16px' }}>
          <div className="ctools" style={{ marginBottom: 6 }}>
            <label className="field" style={{ flex: '0 1 320px' }}><svg aria-hidden="true"><use href="#i-search" /></svg>
              <input id="shard-server-id" inputMode="numeric" autoComplete="off" aria-label="Find your server’s shard" placeholder="Discord server ID" value={value} maxLength={24}
                onChange={event => { setValue(event.target.value); setSubmittedId(null) }} />
            </label>
            <button className="btn" type="submit"><Search size={16} aria-hidden />Find shard</button>
          </div>
          <p className="m" role="status" style={{ margin: 0 }}>
            {submittedId !== null && (result === null ? 'ENTER A VALID DISCORD SERVER ID.'
              : selected ? `SHARD ${result} · ${selected.connected ? 'CONNECTED' : 'DISCONNECTED'}`
                : `SHARD ${result} · NO REPORT RECEIVED`)}
          </p>
        </form>}
        <div className="shards">
          {snapshot.shards.map(shard => (
            <div key={shard.id} className="shard" style={result === shard.id ? { borderColor: 'var(--cy)' } : undefined}>
              <div style={{ display: 'flex', justifyContent: 'space-between' }}><b>Shard {shard.id}</b>
                <span className={`chip ${!fresh ? 'mu' : shard.connected ? 'ok' : 'bad'}`}><i />{fresh ? shard.connected ? 'Connected' : 'Disconnected' : 'Stale'}</span></div>
              {fresh && <dl><dt>Latency</dt><dd>{shard.latencyMs === null ? '—' : `${shard.latencyMs} ms`}</dd><dt>Available servers</dt><dd>{shard.servers.toLocaleString('en')}</dd></dl>}
            </div>
          ))}
        </div>
        <p className="note" style={{ padding: '0 24px 20px', margin: 0 }}>Last report <time dateTime={snapshot.checkedAt}>{updatedTime.format(new Date(snapshot.checkedAt))}</time> (Bangkok time)</p>
      </>}
    </section>
  )
}

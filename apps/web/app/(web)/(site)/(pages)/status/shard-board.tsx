'use client'

import { Search } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { useLocale } from '@/components/i18n/locale-provider'
import { localize } from '@/lib/i18n'
import { shardForServer, type ShardReport } from '@/lib/status/shards'

const updatedTime = {
  th: new Intl.DateTimeFormat('th-TH', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'Asia/Bangkok' }),
  en: new Intl.DateTimeFormat('en', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'Asia/Bangkok' }),
}

export function ShardBoard({ report, failed }: { report?: ShardReport; failed: boolean }) {
  const locale = useLocale()
  const t = (th: string, en: string) => localize(locale, th, en)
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
        <div><h3 id="gateway-shards">{t('การเชื่อมต่อ Discord Gateway (shard)', 'Discord Gateway shards')}</h3><p className="note" style={{ fontSize: 14, color: 'var(--dim)', margin: 0 }}>{t('สถานะการเชื่อมต่อ ความหน่วง และจำนวนเซิร์ฟเวอร์ที่ใช้งานได้', 'Connection state, heartbeat latency, and available servers.')}</p></div>
        {snapshot && <span className={`chip ${fresh ? 'ok' : 'mu'}`}><i />{fresh ? t(`เชื่อมต่อ ${snapshot.shards.filter(shard => shard.connected).length} / ${snapshot.shardCount}`, `${snapshot.shards.filter(shard => shard.connected).length} / ${snapshot.shardCount} connected`) : t('รายงานล่าสุด · เก่าแล้ว', 'Last report · stale')}</span>}
      </div>
      {!snapshot && <p className="note" style={{ padding: '0 24px 24px', margin: 0 }} role="status">
        {failed || report?.mode === 'unavailable' ? t('ตรวจสถานะ shard ไม่ได้ชั่วคราว', 'Shard monitoring is temporarily unavailable.')
          : report?.mode === 'unconfigured' ? t('ยังไม่ได้ตั้งค่าการตรวจ shard', 'Shard monitoring is not configured yet.')
            : t('กำลังรอรายงานจาก Discord Gateway', 'Waiting for a Discord Gateway report.')}
      </p>}
      {snapshot && <>
        {fresh && <form onSubmit={findShard} style={{ padding: '0 24px 16px' }}>
          <div className="ctools" style={{ marginBottom: 6 }}>
            <label className="field" style={{ flex: '0 1 320px' }}><svg aria-hidden="true"><use href="#i-search" /></svg>
              <input id="shard-server-id" inputMode="numeric" autoComplete="off" aria-label={t('ค้นหา shard ของเซิร์ฟเวอร์คุณ', 'Find your server’s shard')} placeholder={t('ID เซิร์ฟเวอร์ Discord', 'Discord server ID')} value={value} maxLength={24}
                onChange={event => { setValue(event.target.value); setSubmittedId(null) }} />
            </label>
            <button className="btn" type="submit"><Search size={16} aria-hidden />{t('ค้นหา shard', 'Find shard')}</button>
          </div>
          <p className="m" role="status" style={{ margin: 0 }}>
            {submittedId !== null && (result === null ? t('ใส่ ID เซิร์ฟเวอร์ Discord ให้ถูกต้อง', 'ENTER A VALID DISCORD SERVER ID.')
              : selected ? `SHARD ${result} · ${selected.connected ? t('เชื่อมต่ออยู่', 'CONNECTED') : t('หลุดการเชื่อมต่อ', 'DISCONNECTED')}`
                : `SHARD ${result} · ${t('ยังไม่มีรายงาน', 'NO REPORT RECEIVED')}`)}
          </p>
        </form>}
        <div className="shards">
          {snapshot.shards.map(shard => (
            <div key={shard.id} className="shard" style={result === shard.id ? { borderColor: 'var(--cy)' } : undefined}>
              <div style={{ display: 'flex', justifyContent: 'space-between' }}><b>Shard {shard.id}</b>
                <span className={`chip ${!fresh ? 'mu' : shard.connected ? 'ok' : 'bad'}`}><i />{fresh ? shard.connected ? t('เชื่อมต่ออยู่', 'Connected') : t('หลุดการเชื่อมต่อ', 'Disconnected') : t('เก่าแล้ว', 'Stale')}</span></div>
              {fresh && <dl><dt>{t('ความหน่วง', 'Latency')}</dt><dd>{shard.latencyMs === null ? '—' : `${shard.latencyMs} ms`}</dd><dt>{t('เซิร์ฟเวอร์', 'Available servers')}</dt><dd>{shard.servers.toLocaleString('en')}</dd></dl>}
            </div>
          ))}
        </div>
        <p className="note" style={{ padding: '0 24px 20px', margin: 0 }}>{t('รายงานล่าสุด ', 'Last report ')}<time dateTime={snapshot.checkedAt}>{updatedTime[locale].format(new Date(snapshot.checkedAt))}</time>{t(' (เวลาไทย)', ' (Bangkok time)')}</p>
      </>}
    </section>
  )
}

'use client'

import { useState } from 'react'
import type { Guide } from '@/lib/docs'

type Entry = NonNullable<Guide['reference']>[number]

const kindLabel: Record<string, string> = { Commands: 'คำสั่ง', Variables: 'ตัวแปร', Setup: 'การตั้งค่า' }

export function GuideReference({ entries }: { entries: Entry[] }) {
  const [kind, setKind] = useState<Entry['kind'] | null>(null)
  const kinds = [...new Set(entries.map(entry => entry.kind))]
  const scope = kind ?? kinds[0]

  return <section className="fui-ref" aria-labelledby="guide-reference-title">
    <div className="cgh"><span id="guide-reference-title">รายละเอียดฟีเจอร์</span><span className="m">{entries.length}</span></div>
    {kinds.length > 1 && <div className="seg" role="group" aria-label="Reference category">
      {kinds.map(item => <button key={item} type="button" className={item === scope ? 'on' : undefined} aria-pressed={item === scope} onClick={() => setKind(item)}>{kindLabel[item]}<span>{entries.filter(entry => entry.kind === item).length}</span></button>)}
    </div>}
    <dl className="clist">
      {entries.filter(entry => entry.kind === scope).map(entry => <div key={entry.name} className="panel cmd">
        <dt><code className="wrap-anywhere">{entry.name}</code><span className="tag">{kindLabel[entry.kind]}</span></dt>
        <dd style={{ margin: 0, color: '#c1cae3', fontSize: 14.5, gridColumn: 'span 2' }}>{entry.description}</dd>
      </div>)}
    </dl>
  </section>
}

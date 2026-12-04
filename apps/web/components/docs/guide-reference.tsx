'use client'

import { useState } from 'react'
import type { Guide } from '@/lib/docs'

type Entry = NonNullable<Guide['reference']>[number]

export function GuideReference({ entries }: { entries: Entry[] }) {
  const [kind, setKind] = useState<Entry['kind'] | null>(null)
  const kinds = [...new Set(entries.map(entry => entry.kind))]
  const scope = kind ?? kinds[0]

  return <section className="grid min-w-0 gap-3" aria-labelledby="guide-reference-title">
    <h2 id="guide-reference-title">Feature reference</h2>
    <div className="flex flex-wrap gap-2" aria-label="Reference category">
      {kinds.map(item => <button key={item} className="button min-h-11" type="button"
        aria-pressed={item === scope} onClick={() => setKind(item)}>{item}</button>)}
    </div>
    <dl className="grid gap-2">
      {entries.filter(entry => entry.kind === scope).map(entry => <div key={entry.name} className="rounded-lg border border-white/10 p-3">
        <dt className="break-words font-semibold">{entry.name}</dt>
        <dd className="muted mt-1 text-sm">{entry.description}</dd>
      </div>)}
    </dl>
  </section>
}

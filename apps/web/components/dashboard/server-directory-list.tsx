'use client'

import { useState } from 'react'

type DirectoryRow = { id: string; name: string; type: string; href?: string }

export function ServerDirectoryList({ rows, label }: { rows: DirectoryRow[]; label: string }) {
  const [query, setQuery] = useState('')
  const term = query.trim().toLocaleLowerCase()
  const matches = rows.filter(row => `${row.name} ${row.type}`.toLocaleLowerCase().includes(term))

  return <>
    <label className="block max-w-sm">
      <span className="sr-only">Find {label}</span>
      <input className="field w-full" type="search" value={query} onChange={event => setQuery(event.target.value)} placeholder={`Find ${label}`} />
    </label>
    <p className="muted text-sm" role="status">{matches.length} of {rows.length} {label}</p>
    {matches.length > 0 && <ul className="divide-y divide-white/10 overflow-hidden rounded-xl border border-white/10">
      {matches.map(({ id, name, type, href }) => (
        <li key={id} className="flex flex-wrap items-center justify-between gap-2 px-4 py-3">
          {href ? <a href={href} target="_blank" rel="noopener noreferrer" className="break-words text-indigo-100 hover:underline">{name}</a> : <span className="break-words">{name}</span>}
          <span className="muted text-sm">{type}</span>
        </li>
      ))}
    </ul>}
  </>
}

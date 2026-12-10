'use client'

import { useEffect, useId, useRef, useState, type KeyboardEvent } from 'react'
import { Bot, UserRound, X } from 'lucide-react'
import { memberIdPattern, type MemberOption } from '@/lib/dashboard/members'
import type { StaffModule } from '@/lib/community/settings'

type Props = {
  guildId: string
  label: string
  /** The page's Prism Manager module, so managers with that module can search too. */
  module?: StaffModule
  /** Submits the chosen ID with an uncontrolled form. */
  name?: string
  value?: string
  defaultValue?: string
  onChange?: (id: string, member?: MemberOption) => void
  required?: boolean
  hint?: string
  placeholder?: string
  disabled?: boolean
  className?: string
}

type Search = { query: string; members: MemberOption[] } | { query: string; error: string }

function Avatar({ member }: { member: MemberOption }) {
  return <span className="grid size-8 shrink-0 place-items-center overflow-hidden rounded-full bg-white/10" aria-hidden="true">
    {member.avatarUrl ? <span className="size-full bg-cover" style={{ backgroundImage: `url(${JSON.stringify(member.avatarUrl)})` }} />
      : member.bot ? <Bot size={16} /> : <UserRound size={16} />}
  </span>
}

function Who({ member }: { member: MemberOption }) {
  return <span className="min-w-0">
    <span className="block truncate font-medium">{member.name}{member.bot && <span className="muted font-normal"> · bot</span>}</span>
    <span className="muted block truncate text-xs font-normal">@{member.username} · <span className="font-mono">{member.id}</span></span>
  </span>
}

/** Finds a server member by name, or takes a pasted ID, and gives the parent their Discord ID. */
export function MemberPicker({ guildId, label, module, name, value, defaultValue, onChange, required, hint, placeholder, disabled, className }: Props) {
  const id = useId()
  const input = useRef<HTMLInputElement>(null)
  const root = useRef<HTMLDivElement>(null)
  const cache = useRef(new Map<string, Search>())
  const [text, setText] = useState(value ?? defaultValue ?? '')
  const [chosen, setChosen] = useState<MemberOption | null>(null)
  const [open, setOpen] = useState(false)
  const [active, setActive] = useState(0)
  const [search, setSearch] = useState<Search | null>(null)
  const query = text.trim().replace(/^<@!?(\d{17,20})>$/, '$1').replace(/^@/, '')
  const typedId = memberIdPattern.test(query) ? query : ''
  const current = chosen?.id ?? typedId

  // A parent that clears or sets the ID (after Add, for example) resets the picker.
  const [seen, setSeen] = useState(value)
  if (value !== seen) {
    setSeen(value)
    if (value !== undefined && value !== current) {
      setText(value)
      setChosen(null)
    }
  }

  const answer = search?.query === query ? search : null
  const loading = !!query && !chosen && !answer
  const members = answer && 'members' in answer ? answer.members : []
  const match = typedId ? members.find(member => member.id === typedId) : undefined

  useEffect(() => {
    if (!query || chosen) return
    const known = cache.current.get(query)
    let stopped = false
    const controller = new AbortController()
    const timer = setTimeout(async () => {
      if (known) return setSearch(known)
      let result: Search
      try {
        const params = new URLSearchParams({ guildId, query })
        if (module) params.set('module', module)
        const response = await fetch('/api/dashboard/members?' + params, { signal: controller.signal })
        const body = await response.json().catch(() => null) as { members?: MemberOption[]; error?: string } | null
        result = response.ok && Array.isArray(body?.members) ? { query, members: body.members }
          : { query, error: body?.error ?? 'Search isn’t available right now. Paste the member ID instead.' }
        if (response.ok) cache.current.set(query, result)
      } catch {
        if (stopped) return
        result = { query, error: 'Search isn’t available right now. Paste the member ID instead.' }
      }
      if (!stopped) setSearch(result)
    }, known ? 0 : 300)
    return () => {
      stopped = true
      clearTimeout(timer)
      controller.abort()
    }
  }, [query, chosen, guildId, module])

  // A form reset (after a warning is recorded, for example) also resets the picker.
  useEffect(() => {
    const form = root.current?.closest('form')
    if (!form) return
    const reset = () => {
      setChosen(null)
      setText(defaultValue ?? '')
      setOpen(false)
    }
    form.addEventListener('reset', reset)
    return () => form.removeEventListener('reset', reset)
  }, [defaultValue])

  // Native form checks: a typed name must become a chosen member before the form submits.
  useEffect(() => {
    input.current?.setCustomValidity(query && !current ? 'Choose a member from the list, or paste their Discord ID.' : '')
  }, [query, current])

  function change(next: string) {
    setText(next)
    setActive(0)
    setOpen(true)
    const trimmed = next.trim().replace(/^<@!?(\d{17,20})>$/, '$1').replace(/^@/, '')
    onChange?.(memberIdPattern.test(trimmed) ? trimmed : '')
  }

  function choose(member: MemberOption) {
    setChosen(member)
    setText('')
    setOpen(false)
    onChange?.(member.id, member)
  }

  function clear() {
    setChosen(null)
    setText('')
    onChange?.('')
    requestAnimationFrame(() => input.current?.focus())
  }

  function keys(event: KeyboardEvent<HTMLInputElement>) {
    const list = typedId ? [] : members
    if (event.key === 'Escape') setOpen(false)
    else if (event.key === 'ArrowDown' && list.length) { event.preventDefault(); setOpen(true); setActive(index => (index + 1) % list.length) }
    else if (event.key === 'ArrowUp' && list.length) { event.preventDefault(); setOpen(true); setActive(index => (index - 1 + list.length) % list.length) }
    else if (event.key === 'Enter' && open && list[active]) { event.preventDefault(); choose(list[active]) }
  }

  const listId = `${id}-list`
  const hintId = `${id}-hint`
  const showList = open && !!query && !typedId && !chosen
  let status: string | null = null
  if (!chosen && query) {
    if (answer && 'error' in answer) status = answer.error
    else if (typedId) status = loading ? 'Looking up this ID…' : match ? null : 'No member with this ID is in the server. Prism will still use it.'
  }

  return <div ref={root} className={'grid min-w-0 gap-1 text-sm font-medium ' + (className ?? '')}>
    <label htmlFor={id}>{label}</label>
    {name && <input type="hidden" name={name} value={current} />}
    {chosen ? <div className="flex min-h-11 min-w-0 items-center gap-3 rounded-[9px] border border-white/15 bg-[#0d111a] px-3 py-1.5">
      <Avatar member={chosen} />
      <Who member={chosen} />
      <button type="button" className="ml-auto grid size-11 shrink-0 place-items-center rounded-full text-zinc-300 hover:bg-white/10 disabled:opacity-50"
        onClick={clear} disabled={disabled} aria-label={`Change ${label.toLowerCase()}`} title="Change"><X size={16} /></button>
    </div> : <div className="relative min-w-0">
      <input ref={input} id={id} className="field min-h-11 w-full font-normal" value={text} required={required} disabled={disabled}
        placeholder={placeholder ?? 'Type a name or paste an ID'} autoComplete="off" spellCheck={false} maxLength={40}
        role="combobox" aria-expanded={showList} aria-controls={listId} aria-autocomplete="list" aria-describedby={hint || status ? hintId : undefined}
        aria-activedescendant={showList && members[active] ? `${id}-option-${active}` : undefined}
        onChange={event => change(event.target.value)} onKeyDown={keys} onFocus={() => setOpen(true)} onBlur={() => setOpen(false)} />
      {showList && <ul id={listId} role="listbox" aria-label={label}
        className="absolute inset-x-0 top-full z-30 mt-1 max-h-72 overflow-y-auto overscroll-contain rounded-[13px] border border-white/15 bg-[#0d111a] p-1 shadow-2xl">
        {loading ? <li className="muted px-3 py-2 text-sm font-normal" role="presentation">Searching…</li>
          : answer && 'error' in answer ? <li className="px-3 py-2 text-sm font-normal text-amber-100" role="presentation">{answer.error}</li>
          : !members.length ? <li className="muted px-3 py-2 text-sm font-normal" role="presentation">No member’s name starts with “{query}”. Try the start of their username or nickname, or paste their ID.</li>
          : members.map((member, index) => <li key={member.id} id={`${id}-option-${index}`} role="option" aria-selected={index === active}
            className={'flex cursor-pointer items-center gap-3 rounded-lg px-2 py-1.5 text-sm ' + (index === active ? 'bg-white/10' : '')}
            onMouseDown={event => event.preventDefault()} onMouseEnter={() => setActive(index)} onClick={() => choose(member)}>
            <Avatar member={member} /><Who member={member} />
          </li>)}
      </ul>}
    </div>}
    {!chosen && match && <span className="flex min-w-0 items-center gap-2 text-xs font-normal text-emerald-200"><Avatar member={match} /><Who member={match} /></span>}
    {(hint || status) && <span id={hintId} className="muted text-xs font-normal leading-relaxed">{status ?? hint}</span>}
  </div>
}

'use client'

import { useEffect, useMemo, useState } from 'react'
import { Copy, Download, Eye, FileJson, Plus, RotateCcw, Trash2, Upload } from 'lucide-react'

type Field = { name: string; value: string; inline: boolean }
type Embed = {
  title: string; url: string; description: string; color: string
  authorName: string; authorUrl: string; authorIcon: string
  thumbnail: string; image: string
  footerText: string; footerIcon: string; timestamp: boolean
  fields: Field[]
}
type Message = { content: string; username: string; avatar: string; embeds: Embed[] }
const blankEmbed = (): Embed => ({
  title: '', url: '', description: '', color: '#9296ff',
  authorName: '', authorUrl: '', authorIcon: '', thumbnail: '', image: '',
  footerText: '', footerIcon: '', timestamp: false, fields: [],
})
const initial: Message = {
  content: '', username: 'Prism', avatar: '', embeds: [blankEmbed()],
}
const inputClass = 'mt-1 w-full rounded-lg border border-white/10 bg-[#0b0e15] px-3 py-2.5 text-sm text-zinc-100 placeholder:text-zinc-600 focus:border-indigo-300/60 focus:outline-none'
const labelClass = 'block text-xs font-semibold uppercase tracking-wide text-zinc-400'

function FieldInput({ label, value, onChange, placeholder = '' }: {
  label: string; value: string; onChange: (value: string) => void; placeholder?: string
}) {
  return <label className={labelClass}>{label}<input className={inputClass} value={value} placeholder={placeholder} onChange={e => onChange(e.target.value)} /></label>
}

function EmbedPreview({ embed }: { embed: Embed }) {
  return <div className="overflow-hidden rounded-md border-l-4 bg-[#202127] p-3 text-sm shadow-sm" style={{ borderLeftColor: embed.color || '#9296ff' }}>
    {embed.authorName && <div className="mb-2 flex items-center gap-2 text-xs font-semibold text-zinc-200">
      {embed.authorIcon && <img src={embed.authorIcon} alt="" className="size-5 rounded-full object-cover" />}
      {embed.authorName}
    </div>}
    {embed.title && <div className="mb-1 font-semibold text-[#00a8fc]">{embed.title}</div>}
    {embed.description && <p className="whitespace-pre-wrap break-words text-sm leading-relaxed text-zinc-200">{embed.description}</p>}
    {embed.fields.length > 0 && <div className="mt-3 grid grid-cols-2 gap-3">
      {embed.fields.map((field, index) => <div key={index} className={field.inline ? '' : 'col-span-2'}>
        <div className="font-semibold text-zinc-100">{field.name || 'Field name'}</div>
        <div className="whitespace-pre-wrap break-words text-zinc-300">{field.value || 'Field value'}</div>
      </div>)}
    </div>}
    {embed.thumbnail && <img src={embed.thumbnail} alt="" className="mt-3 ml-auto max-h-24 max-w-24 rounded object-cover" />}
    {embed.image && <img src={embed.image} alt="" className="mt-3 max-h-64 w-full rounded object-cover" />}
    {(embed.footerText || embed.timestamp) && <div className="mt-3 flex items-center gap-2 border-t border-white/10 pt-2 text-[11px] text-zinc-400">
      {embed.footerIcon && <img src={embed.footerIcon} alt="" className="size-4 rounded-full object-cover" />}
      {embed.footerText}{embed.timestamp && <><span>·</span>{new Date().toLocaleString()}</>}
    </div>}
  </div>
}

export function EmbedStudio() {
  const [message, setMessage] = useState<Message>(initial)
  const [selected, setSelected] = useState(0)
  const [notice, setNotice] = useState('')
  const [jsonOpen, setJsonOpen] = useState(false)
  const [jsonText, setJsonText] = useState('')
  const [showPreview, setShowPreview] = useState(true)
  const active = message.embeds[selected] ?? message.embeds[0]
  const payload = useMemo(() => ({
    content: message.content || undefined,
    embeds: message.embeds.map(embed => ({
      ...(embed.title && { title: embed.title }),
      ...(embed.url && { url: embed.url }),
      ...(embed.description && { description: embed.description }),
      color: Number.parseInt((embed.color || '#9296ff').replace('#', ''), 16),
      ...(embed.authorName && { author: { name: embed.authorName, ...(embed.authorUrl && { url: embed.authorUrl }), ...(embed.authorIcon && { icon_url: embed.authorIcon }) } }),
      ...(embed.thumbnail && { thumbnail: { url: embed.thumbnail } }),
      ...(embed.image && { image: { url: embed.image } }),
      ...(embed.fields.length && { fields: embed.fields.filter(field => field.name || field.value).map(field => ({ ...field })) }),
      ...(embed.footerText && { footer: { text: embed.footerText, ...(embed.footerIcon && { icon_url: embed.footerIcon }) } }),
      ...(embed.timestamp && { timestamp: new Date().toISOString() }),
    })),
  }), [message])
  const json = JSON.stringify(payload, null, 2)

  useEffect(() => {
    try {
      const saved = localStorage.getItem('prism:embed-studio:draft')
      if (saved) {
        const parsed = JSON.parse(saved) as Message
        if (parsed && Array.isArray(parsed.embeds) && parsed.embeds.length) setMessage(parsed)
      }
    } catch { /* Ignore invalid local drafts. */ }
  }, [])

  function update<K extends keyof Embed>(key: K, value: Embed[K]) {
    setMessage(current => ({ ...current, embeds: current.embeds.map((embed, index) => index === selected ? { ...embed, [key]: value } : embed) }))
  }
  function saveDraft() {
    try {
      localStorage.setItem('prism:embed-studio:draft', JSON.stringify(message))
      setNotice('Draft saved in this browser.')
    } catch { setNotice('This browser could not save the draft.') }
  }
  async function copyJson() {
    try { await navigator.clipboard.writeText(json); setNotice('Discord JSON copied.') }
    catch { setNotice('Clipboard access is unavailable. Use Export JSON instead.') }
  }
  function importJson() {
    try {
      const parsed = JSON.parse(jsonText)
      if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) throw new Error()
      const embeds = Array.isArray(parsed.embeds) ? parsed.embeds.slice(0, 10).map((item: Record<string, unknown>) => ({
        ...blankEmbed(),
        title: typeof item.title === 'string' ? item.title : '',
        url: typeof item.url === 'string' ? item.url : '',
        description: typeof item.description === 'string' ? item.description : '',
        color: typeof item.color === 'number' ? '#' + item.color.toString(16).padStart(6, '0').slice(-6) : '#9296ff',
        authorName: typeof item.author === 'object' && item.author && 'name' in item.author ? String(item.author.name) : '',
        authorUrl: typeof item.author === 'object' && item.author && 'url' in item.author ? String(item.author.url) : '',
        authorIcon: typeof item.author === 'object' && item.author && 'icon_url' in item.author ? String(item.author.icon_url) : '',
        thumbnail: typeof item.thumbnail === 'object' && item.thumbnail && 'url' in item.thumbnail ? String(item.thumbnail.url) : '',
        image: typeof item.image === 'object' && item.image && 'url' in item.image ? String(item.image.url) : '',
        footerText: typeof item.footer === 'object' && item.footer && 'text' in item.footer ? String(item.footer.text) : '',
        footerIcon: typeof item.footer === 'object' && item.footer && 'icon_url' in item.footer ? String(item.footer.icon_url) : '',
        timestamp: Boolean(item.timestamp),
        fields: Array.isArray(item.fields) ? item.fields.slice(0, 25).map((field: Record<string, unknown>) => ({ name: String(field.name ?? ''), value: String(field.value ?? ''), inline: Boolean(field.inline) })) : [],
      })) : [blankEmbed()]
      setMessage({ content: typeof parsed.content === 'string' ? parsed.content : '', username: 'Prism', avatar: '', embeds: embeds.length ? embeds : [blankEmbed()] })
      setSelected(0); setJsonOpen(false); setNotice('JSON imported into the editor.')
    } catch { setNotice('Invalid Discord message JSON.') }
  }

  return <main className="min-h-screen bg-[#080a10] text-zinc-100">
    <div className="border-b border-white/10 bg-[#0c1019]">
      <div className="mx-auto flex max-w-[1500px] flex-wrap items-center justify-between gap-3 px-4 py-4 sm:px-6">
        <div><div className="text-xs font-bold tracking-[.22em] text-indigo-300">PRISM / WORKSHOP</div><h1 className="mt-1 text-xl font-bold">Message Studio</h1><p className="text-xs text-zinc-500">Design Discord messages with a live preview.</p></div>
        <div className="flex flex-wrap gap-2">
          <button onClick={saveDraft} className="rounded-lg border border-white/10 px-3 py-2 text-xs hover:bg-white/5">Save draft</button>
          <button onClick={() => { setJsonText(json); setJsonOpen(true) }} className="rounded-lg border border-white/10 px-3 py-2 text-xs hover:bg-white/5"><FileJson className="mr-1 inline size-4" />Import / Export</button>
          <button onClick={copyJson} className="rounded-lg bg-indigo-300 px-3 py-2 text-xs font-bold text-slate-950"><Copy className="mr-1 inline size-4" />Copy JSON</button>
        </div>
      </div>
    </div>
    <div className="mx-auto grid max-w-[1500px] gap-4 px-4 py-5 sm:px-6 xl:grid-cols-[minmax(0,1fr)_minmax(360px,.85fr)]">
      <section className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex gap-2 overflow-x-auto">{message.embeds.map((_, index) => <button key={index} onClick={() => setSelected(index)} className={'rounded-lg px-3 py-2 text-xs ' + (selected === index ? 'bg-indigo-300 text-slate-950' : 'border border-white/10 text-zinc-300')}>Embed {index + 1}</button>)}</div>
          <button disabled={message.embeds.length >= 10} onClick={() => { setMessage(current => ({ ...current, embeds: [...current.embeds, blankEmbed()] })); setSelected(message.embeds.length) }} className="rounded-lg border border-white/10 px-3 py-2 text-xs disabled:opacity-40"><Plus className="mr-1 inline size-4" />Add embed</button>
        </div>
        <div className="rounded-xl border border-white/10 bg-[#111620] p-4 sm:p-5">
          <div className="mb-4 flex items-center justify-between"><h2 className="font-semibold">Message content</h2><span className="text-xs text-zinc-500">{message.content.length}/2000</span></div>
          <textarea className={inputClass + ' min-h-24 resize-y'} maxLength={2000} value={message.content} onChange={e => setMessage(current => ({ ...current, content: e.target.value }))} placeholder="Write the message above your embed..." />
        </div>
        {active && <div className="space-y-4 rounded-xl border border-white/10 bg-[#111620] p-4 sm:p-5">
          <div className="flex items-center justify-between"><h2 className="font-semibold">Embed {selected + 1}</h2><button disabled={message.embeds.length <= 1} onClick={() => { setMessage(current => ({ ...current, embeds: current.embeds.filter((_, i) => i !== selected) })); setSelected(Math.max(0, selected - 1)) }} className="text-xs text-rose-300 disabled:opacity-40"><Trash2 className="mr-1 inline size-4" />Remove</button></div>
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="sm:col-span-2"><FieldInput label="Title" value={active.title} onChange={v => update('title', v)} placeholder="Announcement title" /></div>
            <div className="sm:col-span-2"><label className={labelClass}>Description<textarea className={inputClass + ' min-h-32'} maxLength={4096} value={active.description} onChange={e => update('description', e.target.value)} placeholder="Describe your announcement..." /></label></div>
            <FieldInput label="Title URL" value={active.url} onChange={v => update('url', v)} placeholder="https://" />
            <label className={labelClass}>Accent color<div className="mt-1 flex items-center gap-2"><input type="color" value={active.color} onChange={e => update('color', e.target.value)} className="h-10 w-14 rounded border border-white/10 bg-transparent" /><input className={inputClass + ' mt-0'} value={active.color} onChange={e => update('color', e.target.value)} /></div></label>
          </div>
          <div className="border-t border-white/10 pt-4"><h3 className="mb-3 text-sm font-semibold">Author</h3><div className="grid gap-3 sm:grid-cols-2"><FieldInput label="Name" value={active.authorName} onChange={v => update('authorName', v)} /><FieldInput label="Link" value={active.authorUrl} onChange={v => update('authorUrl', v)} /><FieldInput label="Icon URL" value={active.authorIcon} onChange={v => update('authorIcon', v)} /></div></div>
          <div className="border-t border-white/10 pt-4"><h3 className="mb-3 text-sm font-semibold">Media</h3><div className="grid gap-3 sm:grid-cols-2"><FieldInput label="Thumbnail URL" value={active.thumbnail} onChange={v => update('thumbnail', v)} /><FieldInput label="Image URL" value={active.image} onChange={v => update('image', v)} /></div></div>
          <div className="border-t border-white/10 pt-4"><div className="mb-3 flex items-center justify-between"><h3 className="text-sm font-semibold">Fields</h3><button disabled={active.fields.length >= 25} onClick={() => update('fields', [...active.fields, { name: '', value: '', inline: false }])} className="text-xs text-indigo-300 disabled:opacity-40"><Plus className="mr-1 inline size-4" />Add field</button></div>
            <div className="space-y-3">{active.fields.map((field, index) => <div key={index} className="grid gap-2 rounded-lg border border-white/10 p-3 sm:grid-cols-[1fr_1fr_auto]"><FieldInput label="Field name" value={field.name} onChange={v => update('fields', active.fields.map((f, i) => i === index ? { ...f, name: v } : f))} /><FieldInput label="Field value" value={field.value} onChange={v => update('fields', active.fields.map((f, i) => i === index ? { ...f, value: v } : f))} /><div className="flex items-end gap-2"><label className="flex items-center gap-1 text-xs text-zinc-400"><input type="checkbox" checked={field.inline} onChange={e => update('fields', active.fields.map((f, i) => i === index ? { ...f, inline: e.target.checked } : f))} />Inline</label><button onClick={() => update('fields', active.fields.filter((_, i) => i !== index))} className="text-rose-300"><Trash2 className="size-4" /></button></div></div>)}</div>
          </div>
          <div className="border-t border-white/10 pt-4"><h3 className="mb-3 text-sm font-semibold">Footer</h3><div className="grid gap-3 sm:grid-cols-2"><FieldInput label="Footer text" value={active.footerText} onChange={v => update('footerText', v)} /><FieldInput label="Footer icon URL" value={active.footerIcon} onChange={v => update('footerIcon', v)} /><label className="flex items-center gap-2 text-xs text-zinc-400"><input type="checkbox" checked={active.timestamp} onChange={e => update('timestamp', e.target.checked)} />Include timestamp</label></div></div>
        </div>}
      </section>
      <aside className="space-y-3 xl:sticky xl:top-4 xl:self-start">
        <div className="flex items-center justify-between"><h2 className="font-semibold">Discord preview</h2><button onClick={() => setShowPreview(v => !v)} className="text-xs text-zinc-400"><Eye className="mr-1 inline size-4" />{showPreview ? 'Hide' : 'Show'}</button></div>
        {showPreview && <div className="rounded-xl border border-white/10 bg-[#17191f] p-4">
          <div className="mb-3 flex items-center gap-2"><div className="grid size-9 place-items-center rounded-full bg-indigo-300 font-bold text-slate-950">P</div><div><div className="text-sm font-semibold">Prism <span className="ml-1 rounded bg-indigo-500 px-1 py-0.5 text-[9px]">BOT</span></div><div className="text-[10px] text-zinc-500">Today at 12:00 PM</div></div></div>
          {message.content && <p className="mb-3 whitespace-pre-wrap text-sm">{message.content}</p>}
          <div className="space-y-2">{message.embeds.map((embed, index) => <EmbedPreview key={index} embed={embed} />)}</div>
          <p className="mt-3 text-[10px] text-zinc-500">Preview only · No message has been sent.</p>
        </div>}
        <div className="rounded-xl border border-white/10 bg-[#111620] p-4"><div className="mb-2 flex items-center justify-between"><h3 className="text-sm font-semibold">Message JSON</h3><button onClick={() => { const blob = new Blob([json], { type: 'application/json' }); const url = URL.createObjectURL(blob); const anchor = document.createElement('a'); anchor.href = url; anchor.download = 'prism-message.json'; anchor.click(); URL.revokeObjectURL(url) }} className="text-xs text-indigo-300"><Download className="mr-1 inline size-3" />Export</button></div><pre className="max-h-56 overflow-auto whitespace-pre-wrap break-all rounded-lg bg-black/30 p-3 text-[10px] text-zinc-400">{json}</pre></div>
        {notice && <p role="status" className="text-xs text-indigo-200">{notice}</p>}
      </aside>
    </div>
    {jsonOpen && <div className="fixed inset-0 z-50 grid place-items-center bg-black/70 p-4"><div className="w-full max-w-2xl rounded-xl border border-white/10 bg-[#111620] p-5"><h2 className="font-semibold">Import / Export JSON</h2><textarea className={inputClass + ' mt-3 min-h-64 font-mono text-xs'} value={jsonText} onChange={e => setJsonText(e.target.value)} /><div className="mt-3 flex justify-end gap-2"><button onClick={() => setJsonOpen(false)} className="rounded-lg border border-white/10 px-3 py-2 text-xs">Cancel</button><button onClick={importJson} className="rounded-lg bg-indigo-300 px-3 py-2 text-xs font-bold text-slate-950"><Upload className="mr-1 inline size-4" />Import</button><button onClick={() => setJsonText(json)} className="rounded-lg border border-white/10 px-3 py-2 text-xs"><RotateCcw className="mr-1 inline size-4" />Use current</button></div></div></div>}
  </main>
}

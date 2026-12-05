'use client'

import { useState } from 'react'
import { Copy } from 'lucide-react'
import { composeRequest, requestKinds, type RequestDraft } from '@/lib/dashboard/request-composer'
import { Notice, TextField } from './form-kit'

export function RequestComposer() {
  const [draft, setDraft] = useState<RequestDraft>({ kind: 'order', reference: '', amount: '', details: '' })
  const [status, setStatus] = useState('')
  const text = composeRequest(draft)
  const update = (patch: Partial<RequestDraft>) => { setDraft({ ...draft, ...patch }); setStatus('') }

  async function copy() {
    if (!text) return
    try {
      await navigator.clipboard.writeText(text)
      setStatus('Copied. Paste the message into your Discord channel or ticket.')
    } catch {
      setStatus('Clipboard access was unavailable. Select and copy the message below.')
    }
  }

  return <div className="grid min-w-0 max-w-2xl gap-4">
    <label className="grid gap-1 text-sm">Request type
      <select className="field min-h-11 w-full" value={draft.kind} onChange={event => {
        const kind = requestKinds.find(item => item[0] === event.target.value)?.[0]
        if (kind) update({ kind })
      }}>{requestKinds.map(([kind, name]) => <option key={kind} value={kind}>{name}</option>)}</select>
    </label>
    <TextField label="Reference" example="ORDER-1042" value={draft.reference} onChange={reference => update({ reference })} max={40}
      hint="Use letters, digits, dashes or underscores." />
    {draft.kind === 'payment' && <label className="grid gap-1 text-sm">Amount in Thai baht
      <input className="field min-h-11 w-full" inputMode="decimal" maxLength={10} value={draft.amount} onChange={event => update({ amount: event.target.value })} />
      <span className="muted text-xs">Enter a positive amount with up to two decimal places.</span>
    </label>}
    <TextField label="Request details" example="2 × T-shirt (M), deliver to Bangkok" value={draft.details} onChange={details => update({ details })} max={1000} multiline />
    {draft.kind === 'payment' && <Notice>Payment status is confirmed by your team. The composer does not receive money or check slips.</Notice>}
    {text && <label className="grid gap-1 text-sm">Message preview
      <textarea className="field w-full resize-y" value={text} rows={6} readOnly />
    </label>}
    <button className="button button-primary min-h-11 w-fit" type="button" disabled={!text} onClick={() => void copy()}>
      <Copy size={16} aria-hidden /> Copy request
    </button>
    {status && <Notice>{status}</Notice>}
  </div>
}

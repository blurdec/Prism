'use client'

import { useState } from 'react'
import { Check, ChevronDown, Clock3, Copy, ShieldCheck } from 'lucide-react'
import { actorBase, bitfield, type Command, type Permission } from './catalog'

const statusLabels = {
  handled: 'มีตัวจัดการแล้ว',
  spec: 'ระบุในพิมพ์เขียว',
  proposal: 'รูปแบบที่เสนอ',
}

function PermissionRow({ label, permissions }: { label: string; permissions: readonly Permission[] }) {
  return (
    <div className="min-w-0 rounded-lg border border-white/10 bg-white/[0.025] p-3">
      <dt className="text-sm font-semibold">{label}</dt>
      <dd className="muted mt-1 min-w-0 text-xs leading-relaxed">
        {permissions.length ? (
          <>
            <span className="flex flex-wrap gap-x-2 gap-y-1">
              {permissions.map(permission => <code key={permission} className="wrap-anywhere font-mono">{permission}</code>)}
            </span>
            <span className="mt-1 block">Bitfield <code className="font-mono text-cyan-200">{bitfield(permissions)}</code></span>
          </>
        ) : 'ไม่มีสิทธิ์บอทเฉพาะคำสั่ง'}
      </dd>
    </div>
  )
}

export function CommandCard({ command }: { command: Command }) {
  const [copyState, setCopyState] = useState<'idle' | 'success' | 'error'>('idle')
  const statusStyle = {
    handled: 'border-cyan-400/25 bg-cyan-400/10 text-cyan-200',
    spec: 'border-indigo-400/25 bg-indigo-400/10 text-indigo-200',
    proposal: 'border-white/10 bg-white/5 text-zinc-300',
  }

  async function copyExample() {
    try {
      await navigator.clipboard.writeText(command.example)
      setCopyState('success')
    } catch {
      setCopyState('error')
    }
  }

  return (
    <details className="panel group overflow-hidden rounded-xl! border-white/10! bg-white/[0.025]! p-0! open:border-indigo-400/30!">
      <summary className="flex cursor-pointer list-none items-start justify-between gap-3 px-4 py-4 transition-colors hover:bg-white/[0.055] focus-visible:outline focus-visible:-outline-offset-2 focus-visible:outline-cyan-300 group-open:bg-white/[0.035] sm:items-center sm:px-5 [&::-webkit-details-marker]:hidden">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5">
            <code className="wrap-anywhere font-mono text-base font-semibold leading-snug text-indigo-200">{command.name}</code>
            <span className={`rounded-md border px-2 py-0.5 text-xs ${statusStyle[command.status]}`}>
              {statusLabels[command.status]}
            </span>
          </div>
          <p className="muted mt-1.5 text-sm leading-relaxed">{command.description}</p>
        </div>
        <ChevronDown size={19} className="mt-1 shrink-0 text-zinc-400 transition-transform group-open:rotate-180 group-open:text-cyan-200 motion-reduce:transition-none sm:mt-0" aria-hidden="true" />
      </summary>
      <div className="border-t border-white/10 px-4 pb-5 pt-4 sm:px-5">
        <p className="text-sm font-semibold">ตัวอย่าง</p>
        <div className="mt-2 flex min-w-0 flex-wrap items-center justify-between gap-3 rounded-lg border border-white/10 bg-black/40 py-2 pl-3 pr-2">
          <code className="min-w-0 flex-1 wrap-anywhere font-mono text-sm leading-relaxed text-cyan-100">{command.example}</code>
          <button type="button" className="button shrink-0 border-white/10! bg-white/5! px-3! py-1.5! text-sm hover:bg-indigo-400/15! focus-visible:outline-cyan-300" onClick={copyExample} aria-label={`คัดลอกตัวอย่าง ${command.name}`}>
            {copyState === 'success' ? <Check size={15} aria-hidden="true" /> : <Copy size={15} aria-hidden="true" />}
            {copyState === 'success' ? 'คัดลอกแล้ว' : 'คัดลอก'}
          </button>
        </div>
        <p aria-live="polite" className={copyState === 'error' ? 'mt-2 text-sm text-rose-200' : 'sr-only'}>
          {copyState === 'error' ? 'คัดลอกอัตโนมัติไม่ได้ กรุณาเลือกข้อความตัวอย่างแล้วคัดลอก' : copyState === 'success' ? 'คัดลอกคำสั่งแล้ว' : ''}
        </p>

        <p className="mt-4 flex items-center gap-2 text-sm font-semibold">
          <ShieldCheck size={17} className="text-cyan-300" aria-hidden="true" /> สิทธิ์ Discord {command.status !== 'handled' && 'ตามแบบที่เสนอ'}
        </p>
        <dl className="mt-3 grid gap-2.5 sm:grid-cols-2">
          <PermissionRow label="ผู้ใช้" permissions={[...actorBase, ...(command.actor ?? [])]} />
          <PermissionRow label="บอท" permissions={command.bot ?? []} />
        </dl>
        {command.condition && <p className="muted mt-3 text-sm leading-relaxed">{command.condition}</p>}
        <p className="muted mt-4 flex items-start gap-2 text-sm leading-relaxed">
          <Clock3 size={16} className="mt-0.5 shrink-0 text-indigo-300" aria-hidden="true" />
          <span><strong className="text-zinc-100">คูลดาวน์</strong> {command.cooldown ?? 'อยู่ระหว่างกำหนด'}</span>
        </p>
      </div>
    </details>
  )
}

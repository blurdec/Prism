'use client'

import { useLocale } from '@/components/i18n/locale-provider'
import { localize } from '@/lib/i18n'
import { useState } from 'react'
import { Check, ChevronDown, Clock3, Copy, ShieldCheck } from 'lucide-react'
import { AvailabilityBadge } from '@/components/product/availability'
import { actorBase, bitfield, type Command, type Permission } from './catalog'

function PermissionRow({ label, permissions, empty }: { label: string; permissions: readonly Permission[]; empty: string }) {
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
        ) : empty}
      </dd>
    </div>
  )
}

export function CommandCard({ command }: { command: Command }) {
  const locale = useLocale()
  const t = (th: string, en: string) => localize(locale, th, en)
  const example = typeof command.example === 'string' ? command.example : command.example[locale]
  const noPermissions = t('ไม่มีสิทธิ์เฉพาะคำสั่ง', 'No command-specific permissions')
  const [copyState, setCopyState] = useState<'idle' | 'success' | 'error'>('idle')
  async function copyExample() {
    try {
      await navigator.clipboard.writeText(example)
      setCopyState('success')
    } catch {
      setCopyState('error')
    }
  }

  return (
    <details className="panel group overflow-hidden rounded-xl! border-white/10! bg-white/[0.025]! p-0! open:border-indigo-400/30!">
      <summary className="flex cursor-pointer list-none items-start justify-between gap-3 px-4 py-4 transition-colors hover:bg-white/[0.055] focus-visible:outline focus-visible:-outline-offset-2 focus-visible:outline-cyan-300 group-open:bg-white/[0.035] sm:items-center sm:px-5 [&::-webkit-details-marker]:hidden">
        <span className="block min-w-0">
          <span className="flex flex-wrap items-center gap-x-3 gap-y-1.5">
            <code className="wrap-anywhere font-mono text-base font-semibold leading-snug text-indigo-200">{command.name}</code>
            <AvailabilityBadge status={command.status} locale={locale} />
          </span>
          <span className="muted mt-1.5 block text-sm leading-relaxed">{command.description[locale]}</span>
        </span>
        <ChevronDown size={19} className="mt-1 shrink-0 text-zinc-400 transition-transform group-open:rotate-180 group-open:text-cyan-200 motion-reduce:transition-none sm:mt-0" aria-hidden="true" />
      </summary>
      <div className="border-t border-white/10 px-4 pb-5 pt-4 sm:px-5">
        <p className="text-sm font-semibold">{t('รูปแบบคำสั่ง', 'Syntax')} <code className="font-mono text-indigo-200">{command.syntax ?? command.name}</code></p>
        <p className="mt-3 text-sm font-semibold">{t('ตัวอย่าง', 'Example')}</p>
        <div className="mt-2 flex min-w-0 flex-wrap items-center justify-between gap-3 rounded-lg border border-white/10 bg-black/40 py-2 pl-3 pr-2">
          <code className="min-w-0 flex-1 wrap-anywhere font-mono text-sm leading-relaxed text-cyan-100">{example}</code>
          <button type="button" className="button shrink-0 border-white/10! bg-white/5! px-3! py-1.5! text-sm hover:bg-indigo-400/15! focus-visible:outline-cyan-300" onClick={copyExample} aria-label={t(`คัดลอกตัวอย่าง ${command.name}`, `Copy ${command.name} example`)}>
            {copyState === 'success' ? <Check size={15} aria-hidden="true" /> : <Copy size={15} aria-hidden="true" />}
            {copyState === 'success' ? t('คัดลอกแล้ว', 'Copied') : t('คัดลอก', 'Copy')}
          </button>
        </div>
        <p aria-live="polite" className={copyState === 'error' ? 'mt-2 text-sm text-rose-200' : 'sr-only'}>
          {copyState === 'error' ? t('คัดลอกอัตโนมัติไม่ได้ กรุณาเลือกข้อความตัวอย่างแล้วคัดลอก', 'Copy is unavailable. Select and copy the example manually.') : copyState === 'success' ? t('คัดลอกคำสั่งแล้ว', 'Command copied') : ''}
        </p>

        <p className="mt-4 flex items-center gap-2 text-sm font-semibold">
          <ShieldCheck size={17} className="text-cyan-300" aria-hidden="true" /> {command.status !== 'coming-soon' ? t('สิทธิ์ Discord', 'Discord permissions') : t('สิทธิ์ Discord ตามแบบที่เสนอ', 'Proposed Discord permissions')}
        </p>
        <dl className="mt-3 grid gap-2.5 sm:grid-cols-2">
          <PermissionRow label={t('ผู้ใช้', 'User')} empty={noPermissions} permissions={[...(command.transport === 'prefix' ? ['VIEW_CHANNEL', 'SEND_MESSAGES'] as const : actorBase), ...(command.actor ?? [])]} />
          <PermissionRow label={t('บอท', 'Bot')} empty={noPermissions} permissions={command.bot ?? []} />
        </dl>
        <p className="muted mt-3 text-sm">{t('หากถูกปฏิเสธ ให้ผู้ดูแลตรวจสิทธิ์ของคุณและของบอทในห้องนั้น พร้อมตรวจว่าเปิดใช้งานคำสั่งแล้ว', 'If access is denied, ask a server manager to check your channel permissions, the bot’s permissions, and whether the command is enabled.')}</p>
        {command.condition && <p className="muted mt-3 text-sm leading-relaxed">{command.condition[locale]}</p>}
        <p className="muted mt-4 flex items-start gap-2 text-sm leading-relaxed">
          <Clock3 size={16} className="mt-0.5 shrink-0 text-indigo-300" aria-hidden="true" />
          <span><strong className="text-zinc-100">{t('คูลดาวน์', 'Cooldown')}</strong> {command.cooldown?.[locale] ?? t('อยู่ระหว่างกำหนด', 'To be determined')}</span>
        </p>
      </div>
    </details>
  )
}

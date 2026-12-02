import Image from 'next/image'
import { localize, type Locale } from '@/lib/i18n'
import type { ReactNode } from 'react'
import { PreviewBadge } from './preview-badge'
import { AudioLines, Hash, Pause, SkipForward } from 'lucide-react'

const bars = [7, 13, 10, 18, 27, 15, 32, 23, 13, 25, 34, 18, 12, 24, 31, 19, 11, 16, 8]

function Embed({ command, children, locale }: { command: string; children: ReactNode; locale: Locale }) {
  return (
    <li className="grid min-w-0 grid-cols-[1.75rem_minmax(0,1fr)] items-start gap-2.5 sm:grid-cols-[2rem_minmax(0,1fr)]">
      <span className="grid aspect-square place-items-center rounded-full border border-indigo-300/30 bg-indigo-500/25 text-indigo-100">
        <Image unoptimized src="/brand/prism-avatar.webp" alt="" className="size-full rounded-full object-cover" width={32} height={32} decoding="async" />
      </span>
      <div className="min-w-0">
        <p className="mb-1.5 flex flex-wrap items-baseline gap-x-2 text-xs">
          <strong className="font-semibold text-zinc-100">Prism</strong>
          <span className="rounded bg-indigo-400/15 px-1.5 font-medium text-indigo-200">{localize(locale, 'แอป', 'App')}</span>
          <code className="font-mono text-zinc-400">{command}</code>
          <PreviewBadge locale={locale} />
        </p>
        {children}
      </div>
    </li>
  )
}

export function DiscordPreview({ locale }: { locale: Locale }) {
  return (
    <figure aria-labelledby="discord-preview-caption" className="min-w-0 overflow-hidden rounded-2xl border border-white/12 bg-[#10111b] shadow-2xl shadow-indigo-950/70">
      <figcaption id="discord-preview-caption" className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2 border-b border-white/10 bg-[#15172a] px-3 py-3 sm:px-4">
        <span className="inline-flex items-center gap-1.5 font-mono text-xs font-medium text-zinc-100">
          <Hash size={15} className="text-indigo-300" aria-hidden="true" /> prism-hub
        </span>
        <span className="inline-flex items-center gap-1.5 rounded border border-cyan-300/20 bg-cyan-300/8 px-2 py-0.5 text-xs font-medium text-cyan-100">
          <span className="size-1.5 rounded-full bg-cyan-300" aria-hidden="true" /> {localize(locale, 'ตัวอย่างใน Discord', 'Discord preview')}
        </span>
      </figcaption>

      <ul className="grid gap-3 px-3 py-3 sm:px-4 sm:py-4">
        <Embed command="/play" locale={locale}>
          <div className="rounded-r-lg border border-white/10 border-l-2 border-l-cyan-300 bg-cyan-300/[0.035] px-2.5 py-2 sm:px-3">
            <div className="flex items-center justify-between gap-2">
              <div className="min-w-0">
                <p className="flex items-center gap-1.5 text-xs font-medium text-cyan-200"><AudioLines size={14} aria-hidden="true" /> {localize(locale, 'กำลังเล่น', 'Now playing')}</p>
                <p className="mt-0.5 text-sm font-bold leading-tight">Afterglow</p>
                <p className="text-xs leading-snug text-zinc-400">Prism</p>
              </div>
              <div className="hidden h-9 shrink-0 items-center gap-[3px] min-[400px]:flex" aria-hidden="true">
                {bars.map((height, index) => (
                  <span className={`w-0.5 rounded-full ${index < 8 ? 'bg-cyan-300/80' : 'bg-indigo-300/45'}`} key={index} style={{ height }} />
                ))}
              </div>
            </div>
            <div className="mt-2 grid grid-cols-[auto_1fr_auto] items-center gap-2 font-mono text-[10px] leading-none text-zinc-300">
              <span>1:24</span>
              <span className="h-1 rounded-full bg-white/10" aria-hidden="true">
                <span className="block h-full w-[42%] rounded-full bg-linear-to-r from-indigo-400 to-cyan-300" />
              </span>
              <span>3:18</span>
            </div>
            <div className="mt-2 flex flex-wrap items-center gap-1.5 text-[11px]">
              <span className="inline-flex items-center gap-1 rounded-sm bg-cyan-300/14 px-1.5 py-0.5 text-cyan-100"><Pause size={11} aria-hidden="true" /> {localize(locale, 'หยุดชั่วคราว', 'Pause')}</span>
              <span className="inline-flex items-center gap-1 rounded-sm bg-white/8 px-1.5 py-0.5 text-zinc-200"><SkipForward size={11} aria-hidden="true" /> {localize(locale, 'ข้ามเพลง', 'Skip')}</span>
            </div>
          </div>
        </Embed>

      </ul>
    </figure>
  )
}

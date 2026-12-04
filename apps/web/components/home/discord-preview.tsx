import Image from 'next/image'
import { localize, type Locale } from '@/lib/i18n'
import type { ReactNode } from 'react'
import { AudioLines, Hash, Pause, Radio, SkipForward } from 'lucide-react'

const bars = [7, 13, 10, 18, 27, 15, 32, 23, 13, 25, 34, 18, 12, 24, 31, 19, 11, 16, 8]

function Message({ command, time, children, locale }: { command?: string; time: string; children: ReactNode; locale: Locale }) {
  return (
    <li className="grid min-w-0 grid-cols-[2rem_minmax(0,1fr)] items-start gap-3 sm:grid-cols-[2.25rem_minmax(0,1fr)]">
      <span className="grid aspect-square place-items-center overflow-hidden rounded-full">
        <Image unoptimized src="/brand/prism-avatar.webp" alt="" className="size-full object-cover" width={36} height={36} decoding="async" />
      </span>
      <div className="min-w-0">
        <p className="mb-1.5 flex flex-wrap items-baseline gap-x-2 text-xs">
          <strong className="text-sm font-semibold text-(--text)">Prism</strong>
          <span className="rounded bg-indigo-400/15 px-1.5 font-medium text-indigo-200">{localize(locale, 'แอป', 'App')}</span>
          <span className="muted tabular-nums">{time}</span>
          {command && <code className="muted font-mono">{command}</code>}
        </p>
        {children}
      </div>
    </li>
  )
}

/** A static Discord channel showing two things Prism posts: a live alert (the dashboard's default template) and a /play card. */
export function DiscordPreview({ locale }: { locale: Locale }) {
  const t = (th: string, en: string) => localize(locale, th, en)
  return (
    <figure aria-labelledby="discord-preview-caption" className="min-w-0 overflow-hidden rounded-2xl border border-white/10 bg-[#10111b] shadow-2xl shadow-indigo-950/60">
      <figcaption id="discord-preview-caption" className="flex items-center gap-1.5 border-b border-white/10 bg-white/[0.035] px-4 py-3 font-mono text-xs font-medium text-(--text)">
        <Hash size={15} className="text-indigo-300" aria-hidden="true" /> prism-hub
      </figcaption>

      <ul className="grid gap-5 p-4 sm:p-5">
        <Message time="19:02" locale={locale}>
          <p className="mb-1.5 text-sm">{t('มีนาเริ่มไลฟ์แล้ว', 'Mina just went live')}</p>
          <div className="rounded-r-lg border border-white/10 border-l-2 border-l-[#a78bfa] bg-white/[0.03] px-3 py-2.5">
            <p className="flex items-center gap-1.5 text-xs font-medium text-violet-200"><Radio size={14} aria-hidden="true" /> Twitch</p>
            <p className="mt-1 text-sm font-semibold leading-snug">{t('คืนนี้ฟังเพลงและคุยกับคนในเซิร์ฟเวอร์', 'Late-night music and chat with the server')}</p>
            <p className="muted mt-1 text-xs leading-relaxed">{t('หมวดเกม Music', 'Category Music')}<br /><span className="text-sky-300">{t('ดูไลฟ์', 'Watch live')}</span></p>
          </div>
        </Message>

        <Message command="/play" time="19:05" locale={locale}>
          <div className="rounded-r-lg border border-white/10 border-l-2 border-l-cyan-300 bg-cyan-300/[0.035] px-3 py-2.5">
            <div className="flex items-center justify-between gap-2">
              <div className="min-w-0">
                <p className="flex items-center gap-1.5 text-xs font-medium text-cyan-200"><AudioLines size={14} aria-hidden="true" /> {t('กำลังเล่น', 'Now playing')}</p>
                <p className="mt-0.5 text-sm font-semibold leading-tight">Afterglow</p>
                <p className="muted text-xs leading-snug">Prism</p>
              </div>
              <div className="hidden h-9 shrink-0 items-center gap-[3px] min-[400px]:flex" aria-hidden="true">
                {bars.map((height, index) => (
                  <span className={`w-0.5 rounded-full ${index < 8 ? 'bg-cyan-300/80' : 'bg-indigo-300/45'}`} key={index} style={{ height }} />
                ))}
              </div>
            </div>
            <div className="mt-2 grid grid-cols-[auto_1fr_auto] items-center gap-2 font-mono text-[10px] leading-none text-zinc-300 tabular-nums">
              <span>1:24</span>
              <span className="h-1 rounded-full bg-white/10" aria-hidden="true">
                <span className="block h-full w-[42%] rounded-full bg-linear-to-r from-indigo-400 to-cyan-300" />
              </span>
              <span>3:18</span>
            </div>
            <div className="mt-2.5 flex flex-wrap items-center gap-1.5 text-[11px]">
              <span className="inline-flex items-center gap-1 rounded-sm bg-cyan-300/14 px-1.5 py-0.5 text-cyan-100"><Pause size={11} aria-hidden="true" /> {t('หยุดชั่วคราว', 'Pause')}</span>
              <span className="inline-flex items-center gap-1 rounded-sm bg-white/8 px-1.5 py-0.5 text-zinc-200"><SkipForward size={11} aria-hidden="true" /> {t('ข้ามเพลง', 'Skip')}</span>
            </div>
          </div>
        </Message>
      </ul>
    </figure>
  )
}

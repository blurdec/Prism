import type { ReactNode } from 'react'
import { PreviewBadge } from './preview-badge'
import { Activity, AudioLines, Gem, Hash, LockKeyhole, Pause, Plus, SkipForward, Ticket } from 'lucide-react'

const bars = [7, 13, 10, 18, 27, 15, 32, 23, 13, 25, 34, 18, 12, 24, 31, 19, 11, 16, 8]

function Embed({ command, children }: { command: string; children: ReactNode }) {
  return (
    <li className="grid min-w-0 grid-cols-[1.75rem_minmax(0,1fr)] items-start gap-2.5 sm:grid-cols-[2rem_minmax(0,1fr)]">
      <span className="grid aspect-square place-items-center rounded-full border border-indigo-300/30 bg-indigo-500/25 text-indigo-100">
        <Activity size={15} aria-hidden="true" />
      </span>
      <div className="min-w-0">
        <p className="mb-1.5 flex flex-wrap items-baseline gap-x-2 text-xs">
          <strong className="font-semibold text-zinc-100">Prism</strong>
          <span className="rounded bg-indigo-400/15 px-1.5 font-medium text-indigo-200">แอป</span>
          <code className="font-mono text-zinc-400">{command}</code>
          <PreviewBadge />
        </p>
        {children}
      </div>
    </li>
  )
}

export function DiscordPreview() {
  return (
    <figure aria-labelledby="discord-preview-caption" className="min-w-0 overflow-hidden rounded-2xl border border-white/12 bg-[#10111b] shadow-2xl shadow-indigo-950/70">
      <figcaption id="discord-preview-caption" className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2 border-b border-white/10 bg-[#15172a] px-3 py-3 sm:px-4">
        <span className="inline-flex items-center gap-1.5 font-mono text-xs font-medium text-zinc-100">
          <Hash size={15} className="text-indigo-300" aria-hidden="true" /> prism-hub
        </span>
        <span className="inline-flex items-center gap-1.5 rounded border border-cyan-300/20 bg-cyan-300/8 px-2 py-0.5 text-xs font-medium text-cyan-100">
          <span className="size-1.5 rounded-full bg-cyan-300" aria-hidden="true" /> ตัวอย่างใน Discord
        </span>
      </figcaption>

      <ul className="grid gap-3 px-3 py-3 sm:px-4 sm:py-4">
        <Embed command="/play">
          <div className="rounded-r-lg border border-white/10 border-l-2 border-l-cyan-300 bg-cyan-300/[0.035] px-2.5 py-2 sm:px-3">
            <div className="flex items-center justify-between gap-2">
              <div className="min-w-0">
                <p className="flex items-center gap-1.5 text-xs font-medium text-cyan-200"><AudioLines size={14} aria-hidden="true" /> กำลังเล่น</p>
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
              <span className="inline-flex items-center gap-1 rounded-sm bg-cyan-300/14 px-1.5 py-0.5 text-cyan-100"><Pause size={11} aria-hidden="true" /> หยุดชั่วคราว</span>
              <span className="inline-flex items-center gap-1 rounded-sm bg-white/8 px-1.5 py-0.5 text-zinc-200"><SkipForward size={11} aria-hidden="true" /> ข้ามเพลง</span>
            </div>
          </div>
        </Embed>

        <Embed command="/gacha">
          <div className="flex items-center justify-between gap-2 rounded-r-lg border border-white/10 border-l-2 border-l-fuchsia-300 bg-fuchsia-300/[0.05] px-2.5 py-2 sm:px-3">
            <div className="min-w-0">
              <p className="text-xs font-medium text-fuchsia-200">สุ่มได้ <span className="font-mono">Prism Mythic</span></p>
              <p className="mt-0.5 text-sm font-bold leading-tight">Prism Heart</p>
              <p className="text-xs leading-snug text-zinc-400">หัวใจปริซึม</p>
            </div>
            <span className="grid aspect-square w-10 shrink-0 place-items-center rounded-lg border border-fuchsia-300/40 bg-[radial-gradient(circle_at_50%_30%,#632171,#261333_78%)] text-fuchsia-200 shadow-[inset_0_0_12px_#f0abfc36]" aria-hidden="true">
              <Gem size={21} strokeWidth={1.5} />
            </span>
          </div>
        </Embed>

        <Embed command="/ticket open">
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-r-lg border border-white/10 border-l-2 border-l-indigo-300 bg-indigo-300/[0.035] px-2.5 py-2 sm:px-3">
            <div className="min-w-0">
              <p className="flex items-center gap-1.5 text-sm font-bold leading-tight"><Ticket size={15} className="shrink-0 text-indigo-300" aria-hidden="true" /> Ticket Support</p>
              <p className="mt-1 flex items-start gap-1 text-xs leading-snug text-zinc-400"><LockKeyhole size={12} className="shrink-0" aria-hidden="true" /> ห้องส่วนตัวสำหรับคุณและทีมดูแล</p>
            </div>
            <span className="inline-flex shrink-0 items-center gap-1 rounded-sm border border-indigo-300/20 bg-indigo-400/15 px-1.5 py-0.5 text-[11px] text-indigo-100"><Plus size={12} aria-hidden="true" /> เปิดทิกเก็ต</span>
          </div>
        </Embed>
      </ul>
    </figure>
  )
}

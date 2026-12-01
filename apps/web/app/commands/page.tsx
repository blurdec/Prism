import { pageMetadata } from '@/lib/site-metadata'
import { Activity, ArrowUpRight, Terminal } from 'lucide-react'
import { CommandDirectory } from '../../components/commands/command-directory'

export const metadata = pageMetadata({ title: 'คู่มือคำสั่ง Discord', description: 'ค้นหาคำสั่ง Prism ดูตัวอย่าง สิทธิ์ Discord และคูลดาวน์ของแต่ละคำสั่ง', path: '/commands' })

export default function CommandsPage() {
  return (
    <main className="page-shell pb-20">
      <header className="relative isolate grid items-center gap-7 border-b border-white/10 pb-9 pt-10 sm:pb-12 sm:pt-14 lg:grid-cols-[minmax(0,1fr)_21rem] lg:gap-12">
        <div aria-hidden="true" className="pointer-events-none absolute inset-y-0 right-0 -z-10 w-4/5 bg-[radial-gradient(ellipse_at_center,rgba(99,102,241,0.16),transparent_67%)]" />
        <div>
          <p className="eyebrow gap-2! text-cyan-200!"><Terminal size={16} aria-hidden="true" /> เอกสาร Prism</p>
          <h1 className="mt-3 text-4xl font-bold leading-tight tracking-tight sm:text-5xl lg:text-6xl">
            คู่มือคำสั่ง <span className="text-indigo-300">Discord</span>
          </h1>
          <p className="muted mt-4 max-w-2xl text-base leading-relaxed sm:text-lg">
            ค้นหาคำสั่งในแต่ละหมวด ดูวิธีใช้ สิทธิ์ Discord และระยะเวลาที่ต้องรอก่อนใช้ซ้ำ
          </p>
        </div>
        <div className="panel overflow-hidden rounded-xl! border-white/10! bg-black/35! p-0!">
          <p className="flex items-center gap-2.5 border-b border-white/10 bg-white/4 px-4 py-3 text-sm font-semibold sm:px-5">
            <Activity size={17} className="text-cyan-300" aria-hidden="true" /> ลองในเซิร์ฟเวอร์ทดสอบ
          </p>
          <div className="px-4 py-4 sm:px-5">
            <code className="flex items-center gap-2.5 font-mono text-base font-semibold text-cyan-200">
              <Terminal size={17} className="shrink-0 text-indigo-300" aria-hidden="true" /> /prism-status
            </code>
            <p className="muted mt-2 text-sm leading-relaxed">ใช้ได้หลังลงทะเบียนคำสั่งในเซิร์ฟเวอร์ทดสอบ</p>
          </div>
        </div>
      </header>

      <div className="mt-7 sm:mt-9"><CommandDirectory /></div>

      <footer className="muted mt-9 flex flex-wrap items-center gap-2 border-t border-white/10 pt-5 text-sm">
        <a className="inline-flex items-center gap-1.5 text-cyan-200 underline-offset-4 hover:underline focus-visible:outline-cyan-300" href="https://docs.discord.com/developers/topics/permissions">
          คู่มือสิทธิ์ Discord <ArrowUpRight size={15} aria-hidden="true" />
        </a>
      </footer>
    </main>
  )
}

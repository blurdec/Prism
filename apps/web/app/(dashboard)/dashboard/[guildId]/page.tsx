import { pageMetadata } from '@/lib/site-metadata'
import Link from 'next/link'
import { Activity, ArrowUpRight, Coins, Crown, Headphones, LayoutGrid, LogIn, Ticket } from 'lucide-react'
import { ActivityChart } from '@/components/dashboard/activity-chart'
import { DashboardNotice, DashboardShell } from '@/components/dashboard/dashboard-shell'
import styles from '@/components/dashboard/dashboard.module.css'
import { AuditList, ClubComparison, GuildSection } from '@/components/dashboard/guild-details'
import { GuildSettings } from '@/components/dashboard/guild-settings'
import { ServerMark } from '@/components/dashboard/server-mark'
import { TranscriptDemo } from '@/components/dashboard/transcript-demo'
import { Decorator } from '@/components/demo/decorator'
import { MusicPlayer } from '@/components/demo/music-player'
import { getDashboard } from '@/lib/dashboard'

export const metadata = pageMetadata({ title: 'จัดการเซิร์ฟเวอร์', description: 'จัดการเพลง ห้อง เครดิต และทิกเก็ตในแดชบอร์ด Prism', path: '/dashboard', index: false })

const sections = [
  { id: 'overview', label: 'ภาพรวมกิจกรรม', icon: Activity },
  { id: 'decorator', label: 'จัดห้อง Discord', icon: LayoutGrid },
  { id: 'music', label: 'เพลงและ DJ Role', icon: Headphones },
  { id: 'economy', label: 'เครดิต การ์ด และเลเวล', icon: Coins },
  { id: 'tickets', label: 'ทิกเก็ตและบันทึก', icon: Ticket },
  { id: 'club', label: 'Prism Club', icon: Crown },
] as const

export default async function GuildDashboardPage({ params }: { params: Promise<{ guildId: string }> }) {
  const { guildId } = await params
  const data = await getDashboard(guildId)
  const { selectedGuild, stats, settings, status } = data
  const preview = data.mode === 'preview'
  const inviteBase = data.inviteUrl ?? '/invite'
  const inviteUrl = selectedGuild && (preview ? inviteBase : `${inviteBase}?guild_id=${encodeURIComponent(selectedGuild.id)}`)

  return (
    <DashboardShell data={data} guildPage>
      <header className={`${styles.hero} ${styles.guildHero} mb-6 flex flex-wrap items-center justify-between gap-4`}>
        <div className="flex min-w-0 items-center gap-4">
          <ServerMark iconUrl={selectedGuild?.iconUrl} large />
          <div className="min-w-0">
            <p className="mb-1 text-sm font-medium text-indigo-200">จัดการเซิร์ฟเวอร์</p>
            <h1 className="break-words text-2xl font-bold tracking-tight sm:text-4xl">{selectedGuild?.name ?? 'แดชบอร์ด Prism'}</h1>
          </div>
        </div>
        {inviteUrl && <a href={inviteUrl} className="button min-h-11 text-sm">เชิญ Prism เข้า Discord <ArrowUpRight size={15} aria-hidden="true" /></a>}
      </header>

      {status === 'signed-out' && (
        <DashboardNotice title="เชื่อมต่อบัญชี Discord"><p>เข้าสู่ระบบด้วยบัญชีที่มีสิทธิ์จัดการเซิร์ฟเวอร์นี้</p>
          {data.loginUrl && <a href={data.loginUrl} className="button button-primary mt-4 min-h-11"><LogIn size={16} aria-hidden="true" /> เข้าสู่ระบบด้วย Discord</a>}
        </DashboardNotice>
      )}
      {status === 'forbidden' && <DashboardNotice title="เปิดเซิร์ฟเวอร์นี้ไม่ได้" error><p>เลือกเซิร์ฟเวอร์จากรายการที่คุณมีสิทธิ์จัดการ</p></DashboardNotice>}
      {status === 'empty' && <DashboardNotice title="ยังไม่มีข้อมูลของเซิร์ฟเวอร์นี้"><p>เชิญ Prism เข้าเซิร์ฟเวอร์และเชื่อมต่อระบบเพื่อเริ่มเก็บข้อมูล</p></DashboardNotice>}
      {status === 'error' && (
        <DashboardNotice title="โหลดข้อมูลเซิร์ฟเวอร์ไม่สำเร็จ" error>
          <p>{data.error || 'การเชื่อมต่อขัดข้องชั่วคราว'}</p>
          <Link className="button mt-4 min-h-11" href={`/dashboard/${guildId}`}>ลองอีกครั้ง</Link>
        </DashboardNotice>
      )}

      {status === 'ready' && selectedGuild && stats && settings && (
        <div className="grid min-w-0 gap-4 lg:grid-cols-[205px_minmax(0,1fr)] lg:gap-5">
          <nav aria-label="ส่วนต่าง ๆ ของแดชบอร์ด" className={`panel ${styles.consolePanel} self-start p-2! lg:sticky lg:top-24 lg:p-3!`}>
            <ul className="grid grid-cols-2 gap-1 sm:grid-cols-3 lg:block lg:space-y-1">
              {sections.map(({ id, label, icon: Icon }) => (
                <li key={id}><a className="group flex min-h-11 items-center gap-2 rounded-lg border border-transparent px-3 py-2 text-sm font-medium text-zinc-200 transition-colors hover:border-cyan-300/20 hover:bg-cyan-300/8 hover:text-white focus-visible:border-cyan-300/20 focus-visible:bg-cyan-300/8" href={`#${id}`}><Icon size={16} aria-hidden="true" className="shrink-0 text-indigo-300 group-hover:text-cyan-200 group-focus-visible:text-cyan-200" /> <span>{label}</span></a></li>
              ))}
            </ul>
          </nav>
          <div className="min-w-0 space-y-5">
            <ActivityChart stats={stats} />
            <GuildSection id="decorator" title="จัดห้อง Discord" description="ลองเทียบห้องเดิมกับเทมเพลตไทยหรืออังกฤษ แล้วจำลองการสร้างซ้ำและคิวเปลี่ยนชื่อทุก 10 นาที" icon={LayoutGrid}>
              <Decorator />
            </GuildSection>
            <GuildSection id="music" title="เพลงและ DJ Role" description="กำหนดบทบาทผู้ควบคุมเพลง แล้วลองเล่น หยุด ข้าม และปรับระดับเสียงในเครื่องเล่นตัวอย่าง" icon={Headphones}>
              <GuildSettings key={`${selectedGuild.id}:music`} guildId={selectedGuild.id} settings={settings} feature="music" preview={preview} />
              <MusicPlayer />
            </GuildSection>
            <GuildSection id="economy" title="เครดิต การ์ด และเลเวล" description="ดูคูลดาวน์และรางวัล ปรับ XP จากแชต และกำหนดบทบาทเมื่อสมาชิกถึงเลเวลที่ตั้งไว้" icon={Coins}>
              <GuildSettings key={`${selectedGuild.id}:economy`} guildId={selectedGuild.id} settings={settings} feature="economy" preview={preview} />
              <Link className="button min-h-11" href="/cards">เปิดคลังการ์ด Prism <ArrowUpRight size={15} aria-hidden="true" /></Link>
            </GuildSection>
            <GuildSection id="tickets" title="ทิกเก็ตและบันทึก" description="ตั้งค่าบทบาททีมช่วยเหลือ ห้องบันทึกการดูแล และดูประวัติกิจกรรมของเซิร์ฟเวอร์" icon={Ticket}>
              <GuildSettings key={`${selectedGuild.id}:tickets`} guildId={selectedGuild.id} settings={settings} feature="tickets" preview={preview} />
              <AuditList activity={stats.activity} />
              <TranscriptDemo />
            </GuildSection>
            <ClubComparison />
          </div>
        </div>
      )}
    </DashboardShell>
  )
}

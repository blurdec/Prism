import { ArrowRight, ArrowUpRight, BadgeCheck, LogIn, Plus, Settings2 } from 'lucide-react'
import { pageMetadata } from '@/lib/site-metadata'
import Link from 'next/link'
import { DashboardNotice, DashboardShell } from '@/components/dashboard/dashboard-shell'
import styles from '@/components/dashboard/dashboard.module.css'
import { ServerMark } from '@/components/dashboard/server-mark'
import { getDashboard } from '@/lib/dashboard'
import { readInviteResult } from '@/lib/discord/invite-result'

export const metadata = pageMetadata({ title: 'แดชบอร์ดแอดมิน', description: 'เลือกเซิร์ฟเวอร์ Discord เพื่อดูสถิติและตั้งค่า Prism', path: '/dashboard' })

type DashboardQuery = { auth?: string | string[]; invite?: string | string[]; invited?: string | string[]; guild_id?: string | string[] }

function verifiedReturn(query: DashboardQuery) {
  if (query.invite === 'failed') return null
  if (query.invited === undefined && query.guild_id === undefined) return readInviteResult()
  if (query.invited === 'true' && typeof query.guild_id === 'string') return readInviteResult(query.guild_id)
  return null
}

export default async function DashboardPage({ searchParams }: { searchParams: Promise<DashboardQuery> }) {
  const [data, query] = await Promise.all([getDashboard(), searchParams])
  const { guilds, loginUrl, status } = data
  const inviteUrl = data.inviteUrl ?? '/invite'
  const invitationFailed = query.invite === 'failed'
  const invitationReturned = query.invited === 'true'
  const verifiedInvite = await verifiedReturn(query)
  const invitedGuild = verifiedInvite && data.mode === 'live' && data.viewer
    ? guilds.find(guild => guild.id === verifiedInvite.guildId)
    : undefined
  const orderedGuilds = invitedGuild ? [invitedGuild, ...guilds.filter(guild => guild.id !== invitedGuild.id)] : guilds

  return (
    <DashboardShell data={data}>
      <header className={styles.hero}>
        <div className="flex flex-wrap items-end justify-between gap-5">
          <div>
            <p className="mb-3 flex items-center gap-2 text-sm font-medium text-indigo-200"><Settings2 size={16} aria-hidden="true" /> แดชบอร์ด Prism</p>
            <h1 className="text-4xl font-bold tracking-tight sm:text-5xl lg:text-6xl">จัดการเซิร์ฟเวอร์</h1>
            <p className="mt-3 max-w-xl text-sm leading-relaxed text-zinc-300 sm:text-base">เลือกเซิร์ฟเวอร์ Discord ที่คุณมีสิทธิ์จัดการ เพื่อดูสถิติและตั้งค่า Prism</p>
          </div>
          <div id="invite-bot" className="scroll-mt-24">
            <a className="button button-primary min-h-11" href={inviteUrl}><Plus size={17} aria-hidden="true" /> เชิญ Prism เข้า Discord <ArrowUpRight size={15} aria-hidden="true" /></a>
          </div>
        </div>
      </header>

      <div className="mt-8 space-y-4 sm:mt-10">
        {invitationFailed && (
          <DashboardNotice title="ยืนยันการเชิญบอทไม่สำเร็จ" error>
            <p>เปิดหน้าการเชิญใน Discord อีกครั้ง</p>
            <a className="button mt-4 min-h-11" href={inviteUrl}><Plus size={17} aria-hidden="true" /> เชิญ Prism เข้า Discord</a>
          </DashboardNotice>
        )}
        {invitedGuild ? (
          <section className={`${styles.inviteResult} flex flex-wrap items-center justify-between gap-4 rounded-xl border p-4 sm:p-5`} aria-labelledby="invitation-result">
            <div className="flex min-w-0 items-start gap-3">
              <BadgeCheck size={23} aria-hidden="true" className="mt-0.5 shrink-0 text-cyan-200" />
              <div className="min-w-0">
                <h2 id="invitation-result" className="text-lg font-semibold">เชิญ Prism เข้าเซิร์ฟเวอร์แล้ว</h2>
                <p className="mt-1 break-words text-sm text-cyan-50">{invitedGuild.name}</p>
              </div>
            </div>
            <Link className="button button-primary min-h-11" href={`/dashboard/${invitedGuild.id}`}>เปิดเซิร์ฟเวอร์ที่เชิญ <ArrowRight size={17} aria-hidden="true" /></Link>
          </section>
        ) : verifiedInvite ? (
          <DashboardNotice title="Discord ยืนยันการเชิญ Prism แล้ว">
            <p>{data.mode === 'preview' ? 'เชื่อมต่อ Discord และ Supabase เพื่อเปิดแดชบอร์ดของเซิร์ฟเวอร์จริง'
              : status === 'signed-out' ? 'เข้าสู่ระบบด้วย Discord เพื่อเปิดเซิร์ฟเวอร์ที่คุณมีสิทธิ์จัดการ'
                : 'เปิดเซิร์ฟเวอร์จากรายการที่บัญชีนี้มีสิทธิ์จัดการ'}</p>
          </DashboardNotice>
        ) : invitationReturned && !invitationFailed ? (
          <DashboardNotice title="ตรวจสอบผลการเชิญใน Discord">
            <p>หากคุณเพิ่งส่งคำขอเชิญ ให้ตรวจสอบว่า Prism ปรากฏในรายชื่อสมาชิกของเซิร์ฟเวอร์</p>
          </DashboardNotice>
        ) : null}
        {query.auth === 'failed' && <DashboardNotice title="เข้าสู่ระบบ Discord ไม่สำเร็จ" error><p>ลองเชื่อมต่อ Discord อีกครั้ง</p></DashboardNotice>}
        {status === 'signed-out' && (
          <DashboardNotice title="เชื่อมต่อบัญชี Discord">
            <p>เข้าสู่ระบบเพื่อดูเซิร์ฟเวอร์ที่คุณเป็นเจ้าของหรือมีสิทธิ์จัดการ</p>
            {loginUrl && <a className="button button-primary mt-4 min-h-11" href={loginUrl}><LogIn size={16} aria-hidden="true" /> เข้าสู่ระบบด้วย Discord</a>}
          </DashboardNotice>
        )}
        {status === 'error' && (
          <DashboardNotice title="โหลดรายชื่อเซิร์ฟเวอร์ไม่สำเร็จ" error>
            <p>{data.error || 'การเชื่อมต่อขัดข้องชั่วคราว'}</p>
            <Link className="button mt-4 min-h-11" href="/dashboard">ลองอีกครั้ง</Link>
          </DashboardNotice>
        )}
        {status === 'empty' && guilds.length === 0 && (
          <DashboardNotice title="ยังไม่มีเซิร์ฟเวอร์ที่จัดการได้"><p>เข้าสู่ระบบด้วยบัญชีที่เป็นเจ้าของเซิร์ฟเวอร์ หรือขอสิทธิ์จัดการเซิร์ฟเวอร์จากทีมของคุณ</p></DashboardNotice>
        )}
        {guilds.length > 0 && (
          <section aria-labelledby="server-list">
            <div className="mb-4 flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
              <h2 id="server-list" className="text-xl font-semibold sm:text-2xl">เซิร์ฟเวอร์ของคุณ</h2>
              <p className="muted text-sm"><span className="font-mono">{guilds.length}</span> เซิร์ฟเวอร์</p>
            </div>
            <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 lg:gap-4">
              {orderedGuilds.map(guild => (
                <li key={guild.id} className="min-w-0">
                  <Link href={`/dashboard/${guild.id}`} className={`${styles.serverCard} ${guild.id === invitedGuild?.id ? styles.inviteResult : ''} group`}>
                    <ServerMark iconUrl={guild.iconUrl} />
                    <span className="min-w-0 break-words text-lg font-semibold">{guild.name}</span>
                    {guild.id === invitedGuild?.id && <span className="sr-only">เซิร์ฟเวอร์ที่เชิญ Prism</span>}
                    <span className="mt-auto flex w-full items-center justify-between gap-3 border-t border-white/10 pt-3 text-sm text-zinc-300 group-hover:text-cyan-100 group-focus-visible:text-cyan-100">
                      เปิดแดชบอร์ด <ArrowRight size={17} aria-hidden="true" className="shrink-0 text-cyan-200" />
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        )}
      </div>
    </DashboardShell>
  )
}

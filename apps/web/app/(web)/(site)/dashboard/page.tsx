import { ArrowRight, ArrowUpRight, BadgeCheck, LogIn, Plus, Settings2 } from 'lucide-react'
import { pageMetadata } from '@/lib/site-metadata'
import Link from '@/components/i18n/link'
import { getLocale, localize, localizePath } from '@/lib/i18n'
import { DashboardNotice, DashboardShell } from '@/components/dashboard/dashboard-shell'
import styles from '@/components/dashboard/dashboard.module.css'
import { ServerMark } from '@/components/dashboard/server-mark'
import { getDashboard } from '@/lib/dashboard'
import { readInviteResult } from '@/lib/discord/invite-result'

export function generateMetadata() {
  const locale = getLocale()
  return pageMetadata({
    title: localize(locale, 'แดชบอร์ดแอดมิน', 'Admin dashboard'),
    description: localize(locale, 'เลือกเซิร์ฟเวอร์ Discord เพื่อดูสถิติและตั้งค่า Prism', 'Choose a Discord server to view activity and configure Prism.'),
    path: '/dashboard', locale, index: false,
  })
}

type DashboardQuery = { auth?: string | string[]; invite?: string | string[]; invited?: string | string[]; guild_id?: string | string[]; view?: string | string[] }

function verifiedReturn(query: DashboardQuery) {
  if (query.invite === 'failed' || query.invite === 'unverified') return null
  if (query.invited === undefined && query.guild_id === undefined) return readInviteResult()
  if (query.invited === 'true' && typeof query.guild_id === 'string') return readInviteResult(query.guild_id)
  return null
}

export default async function DashboardPage({ searchParams }: { searchParams: Promise<DashboardQuery> }) {
  const locale = getLocale()
  const t = (th: string, en: string) => localize(locale, th, en)
  const [data, query] = await Promise.all([getDashboard(undefined, locale), searchParams])
  const { guilds, loginUrl, status } = data
  const embedView = query.view === 'embeds'
  const signInUrl = loginUrl && (embedView ? `${loginUrl}?returnTo=%2Fmessage-studio` : loginUrl)
  const inviteUrl = localizePath(data.inviteUrl ?? '/invite', locale)
  const invitationFailed = query.invite === 'failed'
  const invitationReturned = query.invited === 'true' || query.invite === 'unverified'
  const verifiedInvite = await verifiedReturn(query)
  const invitedGuild = verifiedInvite && data.mode === 'live' && data.viewer
    ? guilds.find(guild => guild.id === verifiedInvite.guildId)
    : undefined
  const orderedGuilds = invitedGuild ? [invitedGuild, ...guilds.filter(guild => guild.id !== invitedGuild.id)] : guilds

  return (
    <DashboardShell data={data} locale={locale}>
      <header className={styles.hero}>
        <div className="flex flex-wrap items-end justify-between gap-5">
          <div>
            <p className="mb-3 flex items-center gap-2 text-sm font-medium text-indigo-200"><Settings2 size={16} aria-hidden="true" /> {t('แดชบอร์ด Prism', 'Prism dashboard')}</p>
            <h1 className="text-4xl font-bold tracking-tight sm:text-5xl lg:text-6xl">{embedView ? t('ตัวแก้ไข Embed', 'Embed editor') : t('จัดการเซิร์ฟเวอร์', 'Manage your servers')}</h1>
            <p className="mt-3 max-w-xl text-sm leading-relaxed text-zinc-300 sm:text-base">{embedView
                ? t('เลือกเซิร์ฟเวอร์เพื่อสร้าง บันทึก หรือส่ง Embed ผ่าน Prism', 'Choose a server to compose, save, or send an embed with Prism.')
                : t('เลือกเซิร์ฟเวอร์ Discord ที่คุณมีสิทธิ์จัดการ เพื่อดูสถิติและตั้งค่า Prism', 'Choose a Discord server you manage to view activity and configure Prism.')}</p>
          </div>
          <div id="invite-bot" className="scroll-mt-24">
            <a className="button button-primary min-h-11" href={inviteUrl}><Plus size={17} aria-hidden="true" /> {t('เชิญ Prism เข้า Discord', 'Invite Prism to Discord')} <ArrowUpRight size={15} aria-hidden="true" /></a>
          </div>
        </div>
      </header>

      <div className="mt-8 space-y-4 sm:mt-10">
        {invitationFailed && (
          <DashboardNotice title={t('ยืนยันการเชิญบอทไม่สำเร็จ', 'We couldn’t verify the invite')} error>
            <p>{t('เปิดหน้าการเชิญใน Discord อีกครั้ง', 'Reopen the invite in Discord and try again.')}</p>
            <a className="button mt-4 min-h-11" href={inviteUrl}><Plus size={17} aria-hidden="true" /> {t('เชิญ Prism เข้า Discord', 'Invite Prism to Discord')}</a>
          </DashboardNotice>
        )}
        {invitedGuild ? (
          <section className={`${styles.inviteResult} flex flex-wrap items-center justify-between gap-4 rounded-xl border p-4 sm:p-5`} aria-labelledby="invitation-result">
            <div className="flex min-w-0 items-start gap-3">
              <BadgeCheck size={23} aria-hidden="true" className="mt-0.5 shrink-0 text-cyan-200" />
              <div className="min-w-0">
                <h2 id="invitation-result" className="text-lg font-semibold">{t('เชิญ Prism เข้าเซิร์ฟเวอร์แล้ว', 'Prism joined your server')}</h2>
                <p className="mt-1 break-words text-sm text-cyan-50">{invitedGuild.name}</p>
              </div>
            </div>
            <Link className="button button-primary min-h-11" href={`/dashboard/${invitedGuild.id}${embedView ? '?view=embeds' : ''}`}>{t('เปิดเซิร์ฟเวอร์ที่เชิญ', 'Open the server dashboard')} <ArrowRight size={17} aria-hidden="true" /></Link>
          </section>
        ) : verifiedInvite ? (
          <DashboardNotice title={t('Discord ยืนยันการเชิญ Prism แล้ว', 'Discord confirmed your invite')}>
            <p>{data.mode === 'preview' ? t('เชื่อมต่อ Discord และ Supabase เพื่อเปิดแดชบอร์ดของเซิร์ฟเวอร์จริง', 'The live dashboard requires an active Discord and Supabase connection.')
              : status === 'signed-out' ? t('เข้าสู่ระบบด้วย Discord เพื่อเปิดเซิร์ฟเวอร์ที่คุณมีสิทธิ์จัดการ', 'Sign in with Discord to open the servers you manage.')
                : t('เปิดเซิร์ฟเวอร์จากรายการที่บัญชีนี้มีสิทธิ์จัดการ', 'Choose a server that this account can manage.')}</p>
          </DashboardNotice>
        ) : invitationReturned && !invitationFailed ? (
          <DashboardNotice title={t('ตรวจสอบผลการเชิญใน Discord', 'Check the invite in Discord')}>
            <p>{t('หากคุณเพิ่งส่งคำขอเชิญ ให้ตรวจสอบว่า Prism ปรากฏในรายชื่อสมาชิกของเซิร์ฟเวอร์', 'If you just invited Prism, check the server’s member list.')}</p>
          </DashboardNotice>
        ) : null}
        {query.auth === 'unavailable' && (
          <DashboardNotice title={t('ยังไม่เปิดเข้าสู่ระบบ Discord', 'Discord sign-in is unavailable')} error>
            <p>{t('Prism ยังไม่ได้เชื่อมแอป Discord ตอนนี้คุณทดลองตั้งค่าได้จากเซิร์ฟเวอร์ตัวอย่างด้านล่าง', 'Discord sign-in is currently unavailable. Please try again later.')}</p>
          </DashboardNotice>
        )}
        {query.auth === 'failed' && <DashboardNotice title={t('เข้าสู่ระบบ Discord ไม่สำเร็จ', 'Discord sign-in failed')} error><p>{t('ลองเชื่อมต่อ Discord อีกครั้ง', 'Try signing in with Discord again.')}</p></DashboardNotice>}
        {status === 'signed-out' && (
          <DashboardNotice title={t('เชื่อมต่อบัญชี Discord', 'Connect your Discord account')}>
            <p>{t('เข้าสู่ระบบเพื่อดูเซิร์ฟเวอร์ที่คุณเป็นเจ้าของหรือมีสิทธิ์จัดการ', 'Sign in to see the servers you own or manage.')}</p>
            {signInUrl && <a className="button button-primary mt-4 min-h-11" href={localizePath(signInUrl, locale)}><LogIn size={16} aria-hidden="true" /> {t('เข้าสู่ระบบด้วย Discord', 'Sign in with Discord')}</a>}
          </DashboardNotice>
        )}
        {status === 'error' && (
          <DashboardNotice title={t('โหลดรายชื่อเซิร์ฟเวอร์ไม่สำเร็จ', 'Couldn’t load your servers')} error>
            <p>{data.error || t('การเชื่อมต่อขัดข้องชั่วคราว', 'The connection is temporarily unavailable.')}</p>
            <Link className="button mt-4 min-h-11" href={embedView ? '/message-studio' : '/dashboard'}>{t('ลองอีกครั้ง', 'Try again')}</Link>
          </DashboardNotice>
        )}
        {status === 'empty' && guilds.length === 0 && (
          <DashboardNotice title={t('ยังไม่มีเซิร์ฟเวอร์ที่จัดการได้', 'No servers to manage')}><p>{t('เข้าสู่ระบบด้วยบัญชีที่เป็นเจ้าของเซิร์ฟเวอร์ หรือขอสิทธิ์จัดการเซิร์ฟเวอร์จากทีมของคุณ', 'Sign in with an account that owns a server or ask your team for the Manage Server permission.')}</p></DashboardNotice>
        )}
        {guilds.length > 0 && (
          <section aria-labelledby="server-list">
            <div className="mb-4 flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
              <h2 id="server-list" className="text-xl font-semibold sm:text-2xl">{t('เซิร์ฟเวอร์ของคุณ', 'Your servers')}</h2>
              <p className="muted text-sm"><span className="font-mono">{new Intl.NumberFormat(locale).format(guilds.length)}</span> {t('เซิร์ฟเวอร์', guilds.length === 1 ? 'server' : 'servers')}</p>
            </div>
            <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 lg:gap-4">
              {orderedGuilds.map(guild => (
                <li key={guild.id} className="min-w-0">
                  <Link href={`/dashboard/${guild.id}${embedView ? '?view=embeds' : ''}`} className={`${styles.serverCard} ${guild.id === invitedGuild?.id ? styles.inviteResult : ''} group`}>
                    <ServerMark iconUrl={guild.iconUrl} />
                    <span className="min-w-0 break-words text-lg font-semibold">{guild.name}</span>
                    {guild.id === invitedGuild?.id && <span className="sr-only">{t('เซิร์ฟเวอร์ที่เชิญ Prism', 'Server you invited Prism to')}</span>}
                    <span className="mt-auto flex w-full items-center justify-between gap-3 border-t border-white/10 pt-3 text-sm text-zinc-300 group-hover:text-cyan-100 group-focus-visible:text-cyan-100">
                      {embedView ? t('เปิดตัวแก้ไข Embed', 'Open the Embed editor') : t('เปิดแดชบอร์ด', 'Open dashboard')} <ArrowRight size={17} aria-hidden="true" className="shrink-0 text-cyan-200" />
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

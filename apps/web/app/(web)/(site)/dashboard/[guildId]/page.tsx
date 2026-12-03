import { pageMetadata } from '@/lib/site-metadata'
import Link from '@/components/i18n/link'
import { getLocale, localize, localizePath, type Locale } from '@/lib/i18n'
import { Activity, ArrowUpRight, BellRing, Boxes, Coins, Crown, Headphones, LogIn, MessageSquareText, Shield, Ticket } from 'lucide-react'
import { ActivityChart } from '@/components/dashboard/activity-chart'
import { DashboardNotice, DashboardShell } from '@/components/dashboard/dashboard-shell'
import styles from '@/components/dashboard/dashboard.module.css'
import { AuditList, ClubComparison, GuildSection } from '@/components/dashboard/guild-details'
import { EmbedEditor } from '@/components/dashboard/embed-editor'
import { GuildSettings } from '@/components/dashboard/guild-settings'
import { NotificationEditor } from '@/components/dashboard/notification-editor'
import { ChannelAccessCheck } from '@/components/dashboard/channel-access-check'
import { Decorator } from '@/components/demo/decorator'
import { ServerMark } from '@/components/dashboard/server-mark'
import { getDashboard } from '@/lib/dashboard'

type GuildParams = Promise<{ guildId: string }>

export async function generateMetadata({ params }: { params: GuildParams }) {
  const { guildId } = await params
  const locale = getLocale()
  return pageMetadata({
    title: localize(locale, 'จัดการเซิร์ฟเวอร์', 'Server settings'),
    description: localize(locale, 'จัดการเพลง ห้อง เครดิต และทิกเก็ตในแดชบอร์ด Prism', 'Manage music, channels, credits, and tickets in the Prism dashboard.'),
    path: `/dashboard/${encodeURIComponent(guildId)}`, locale, index: false,
  })
}

function getSections(locale: Locale, ready: boolean) {
  const t = (th: string, en: string) => localize(locale, th, en)
  return [
    { title: t('เซิร์ฟเวอร์', 'Server'), items: [
      ...(ready ? [{ id: 'overview', label: t('ภาพรวมกิจกรรม', 'Activity overview'), icon: Activity }] : []),
      { id: 'setup', label: t('ตั้งค่าและสิทธิ์', 'Setup & permissions'), icon: Shield },
      { id: 'decorator', label: t('ห้องเสียงและเทมเพลต', 'Rooms & templates'), icon: Boxes },
    ] },
    { title: t('ฟีเจอร์ของบอท', 'Bot features'), items: [
      ...(ready ? [
        { id: 'music', label: t('เพลงและ DJ Role', 'Music & DJ role'), icon: Headphones },
        { id: 'economy', label: t('เครดิต การ์ด และเลเวล', 'Credits, cards & levels'), icon: Coins },
        { id: 'tickets', label: t('ทิกเก็ตและบันทึก', 'Tickets & activity log'), icon: Ticket },
      ] : []),
      { id: 'embeds', label: t('ตัวแก้ Embed', 'Embed editor'), icon: MessageSquareText },
      { id: 'notifications', label: t('แจ้งเตือนไลฟ์', 'Live alerts'), icon: BellRing },
      ...(ready ? [{ id: 'club', label: 'Prism Club', icon: Crown }] : []),
    ] },
  ]
}

export default async function GuildDashboardPage({ params }: { params: GuildParams }) {
  const { guildId } = await params
  const locale = getLocale()
  const t = (th: string, en: string) => localize(locale, th, en)
  const data = await getDashboard(guildId, locale)
  const { selectedGuild, stats, settings, status } = data
  const preview = data.mode === 'preview'
  const inviteBase = data.inviteUrl ?? '/invite'
  const inviteUrl = selectedGuild && localizePath(preview ? inviteBase : `${inviteBase}?guild_id=${encodeURIComponent(selectedGuild.id)}`, locale)

  const dashboardReady = status === 'ready' && selectedGuild && stats && settings
  const sections = getSections(locale, Boolean(dashboardReady))
  const embedSection = selectedGuild && data.viewer && (
    <GuildSection id="embeds" title={t('ตัวแก้ Embed', 'Embed editor')} description={t('สร้างข้อความประกาศ บันทึกแบบร่าง และส่งผ่าน Prism ไปยังห้อง Discord ที่คุณเลือก', 'Compose an announcement, save a draft, and send it through Prism to a Discord channel you select.')} icon={MessageSquareText}>
      {preview ? (
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="muted max-w-md text-sm">{t('เข้าสู่ระบบด้วยบัญชี Discord ของคุณ แล้วเลือกเซิร์ฟเวอร์ที่คุณมีสิทธิ์จัดการเพื่อใช้ตัวแก้ Embed', 'Sign in with your Discord account and choose a server you can manage to use the Embed editor.')}</p>
          <a href={localizePath('/api/auth/discord', locale)} className="button button-primary"><LogIn size={16} aria-hidden="true" />{t('เข้าสู่ระบบด้วย Discord', 'Sign in with Discord')}</a>
        </div>
      ) : <EmbedEditor key={selectedGuild.id} guildId={selectedGuild.id} />}
    </GuildSection>
  )
  const notificationSection = selectedGuild && data.viewer && (
    <GuildSection id="notifications" title={t('แจ้งเตือนไลฟ์หลายแพลตฟอร์ม', 'Live alerts')} description={t('เลือก Twitch, YouTube หรือ TikTok และปรับข้อความ Embed แยกกัน', 'Choose Twitch, YouTube, or TikTok and customize each Discord embed separately.')} icon={BellRing}>
      <NotificationEditor key={selectedGuild.id} guildId={selectedGuild.id} preview={preview} />
    </GuildSection>
  )

  return (
    <DashboardShell data={data} locale={locale} guildPage>
      <header className={`${styles.hero} ${styles.guildHero} mb-6 flex flex-wrap items-center justify-between gap-4`}>
        <div className="flex min-w-0 items-center gap-4">
          <ServerMark iconUrl={selectedGuild?.iconUrl} large />
          <div className="min-w-0">
            <p className="mb-1 text-sm font-medium text-indigo-200">{t('จัดการเซิร์ฟเวอร์', 'Manage server')}</p>
            <h1 className="break-words text-2xl font-bold tracking-tight sm:text-4xl">{selectedGuild?.name ?? t('แดชบอร์ด Prism', 'Prism dashboard')}</h1>
          </div>
        </div>
        {inviteUrl && <a href={inviteUrl} className="button min-h-11 text-sm">{t('เชิญ Prism เข้า Discord', 'Invite Prism to Discord')} <ArrowUpRight size={15} aria-hidden="true" /></a>}
      </header>

      {status === 'signed-out' && (
        <DashboardNotice title={t('เชื่อมต่อบัญชี Discord', 'Connect your Discord account')}><p>{t('เข้าสู่ระบบด้วยบัญชีที่มีสิทธิ์จัดการเซิร์ฟเวอร์นี้', 'Sign in with a Discord account that can manage this server.')}</p>
          {data.loginUrl && <a href={localizePath(`${data.loginUrl}?returnTo=${encodeURIComponent(`/dashboard/${guildId}`)}`, locale)} className="button button-primary mt-4 min-h-11"><LogIn size={16} aria-hidden="true" /> {t('เข้าสู่ระบบด้วย Discord', 'Sign in with Discord')}</a>}
        </DashboardNotice>
      )}
      {status === 'forbidden' && <DashboardNotice title={t('เปิดเซิร์ฟเวอร์นี้ไม่ได้', 'This server isn’t available')} error><p>{t('เลือกเซิร์ฟเวอร์จากรายการที่คุณมีสิทธิ์จัดการ', 'Choose a server you can manage from the list.')}</p></DashboardNotice>}
      {status === 'empty' && <DashboardNotice title={t('ยังไม่มีข้อมูลของเซิร์ฟเวอร์นี้', 'No server data yet')}><p>{t('เชิญ Prism เข้าเซิร์ฟเวอร์และเชื่อมต่อระบบเพื่อเริ่มเก็บข้อมูล', 'Invite Prism and connect the services to start collecting activity.')}</p></DashboardNotice>}
      {status === 'error' && (
        <DashboardNotice title={t('โหลดข้อมูลเซิร์ฟเวอร์ไม่สำเร็จ', 'Couldn’t load server data')} error>
          <p>{data.error || t('การเชื่อมต่อขัดข้องชั่วคราว', 'The connection is temporarily unavailable.')}</p>
          <Link className="button mt-4 min-h-11" href={`/dashboard/${guildId}`}>{t('ลองอีกครั้ง', 'Try again')}</Link>
        </DashboardNotice>
      )}

      {selectedGuild && data.viewer && (
        <div className="mt-5 grid min-w-0 gap-4 lg:grid-cols-[224px_minmax(0,1fr)] lg:gap-6">
          <nav aria-label={t('ส่วนต่าง ๆ ของแดชบอร์ด', 'Dashboard sections')} className={`panel ${styles.consolePanel} self-start p-3! lg:sticky lg:top-24`}>
            {sections.map(({ title, items }) => (
              <div key={title} className="mb-3 last:mb-0">
                <p className="muted px-2 pt-1 pb-1.5 text-sm font-semibold">{title}</p>
                <ul className="grid grid-cols-2 gap-1 sm:grid-cols-3 lg:grid-cols-1">
                  {items.map(({ id, label, icon: Icon }) => (
                    <li key={id}>
                      <a className="flex min-h-11 items-center gap-2 rounded-lg px-2 text-sm font-medium text-zinc-200 hover:bg-indigo-400/15 focus-visible:bg-indigo-400/15" href={`#${id}`}>
                        <Icon size={16} aria-hidden className="shrink-0 text-indigo-300" /><span>{label}</span>
                      </a>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </nav>
          <div className="min-w-0 space-y-5">
            {dashboardReady && <ActivityChart stats={stats} />}

            <GuildSection id="setup" title={t('ตั้งค่าและสิทธิ์', 'Setup & permissions')} description={t('ตรวจว่าห้องไหนพร้อมส่ง Embed และเปิดเซิร์ฟเวอร์ใน Discord', 'Check which channels are ready for embeds and open your server in Discord.')} icon={Shield}>
              <a href={`https://discord.com/channels/${selectedGuild.id}`} target="_blank" rel="noopener noreferrer" className="button">
                {t('เปิดใน Discord', 'Open in Discord')} <ArrowUpRight size={15} aria-hidden />
              </a>
              {!preview && <ChannelAccessCheck key={selectedGuild.id} guildId={selectedGuild.id} />}
            </GuildSection>

            <GuildSection id="decorator" title={t('ห้องเสียงและเทมเพลต', 'Rooms & templates')} description={t('ดูตัวอย่างการจัดหมวดหมู่และห้อง Discord ก่อนตั้งค่า', 'Try templates with sample channels before setting up Discord.')} icon={Boxes}>
              <details>
                <summary className="w-fit font-semibold text-indigo-100">{t('ลองจัดห้องตัวอย่าง', 'Try a channel layout')}</summary>
                <div className="mt-4"><Decorator /></div>
              </details>
            </GuildSection>

            {dashboardReady && <>
              <GuildSection id="music" title={t('เพลงและ DJ Role', 'Music and DJ role')} description={t('กำหนดบทบาทผู้ควบคุมเพลง แล้วลองเล่น หยุด ข้าม และปรับระดับเสียงในเครื่องเล่นตัวอย่าง', 'Configure the music module and DJ role.')} icon={Headphones}>
                <GuildSettings key={`${selectedGuild.id}:music`} guildId={selectedGuild.id} settings={settings} feature="music" preview={preview} />
              </GuildSection>
              <GuildSection id="economy" title={t('เครดิต การ์ด และเลเวล', 'Credits, cards, and levels')} description={t('ดูคูลดาวน์และรางวัล ปรับ XP จากแชต และกำหนดบทบาทเมื่อสมาชิกถึงเลเวลที่ตั้งไว้', 'Configure chat XP and leveling settings.')} icon={Coins}>
                <GuildSettings key={`${selectedGuild.id}:economy`} guildId={selectedGuild.id} settings={settings} feature="economy" preview={preview} />
                <Link className="button min-h-11" href="/cards">{t('เปิดคลังการ์ด Prism', 'Open the Prism card codex')} <ArrowUpRight size={15} aria-hidden="true" /></Link>
              </GuildSection>
              <GuildSection id="tickets" title={t('ทิกเก็ตและบันทึก', 'Tickets and activity log')} description={t('ตั้งค่าบทบาททีมช่วยเหลือ ห้องบันทึกการดูแล และดูประวัติกิจกรรมของเซิร์ฟเวอร์', 'Review support role settings, configure the moderation log channel, and see recent server activity.')} icon={Ticket}>
                <GuildSettings key={`${selectedGuild.id}:tickets`} guildId={selectedGuild.id} settings={settings} feature="tickets" preview={preview} />
                <AuditList activity={stats.activity} locale={locale} />
              </GuildSection>
            </>}
            {embedSection}
            {notificationSection}
            {dashboardReady && <ClubComparison locale={locale} />}
          </div>
        </div>
      )}
    </DashboardShell>
  )
}

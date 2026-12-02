import { pageMetadata } from '@/lib/site-metadata'
import Link from '@/components/i18n/link'
import { getLocale, localize, localizePath, type Locale } from '@/lib/i18n'
import { Activity, ArrowUpRight, BellRing, Coins, Crown, Headphones, LayoutGrid, LogIn, MessageSquareText, Ticket } from 'lucide-react'
import { ActivityChart } from '@/components/dashboard/activity-chart'
import { DashboardNotice, DashboardShell } from '@/components/dashboard/dashboard-shell'
import styles from '@/components/dashboard/dashboard.module.css'
import { AuditList, ClubComparison, GuildSection } from '@/components/dashboard/guild-details'
import { EmbedEditor } from '@/components/dashboard/embed-editor'
import { GuildSettings } from '@/components/dashboard/guild-settings'
import { NotificationEditor } from '@/components/dashboard/notification-editor'
import { ServerMark } from '@/components/dashboard/server-mark'
import { TranscriptDemo } from '@/components/dashboard/transcript-demo'
import { Decorator } from '@/components/demo/decorator'
import { MusicPlayer } from '@/components/demo/music-player'
import { getDashboard } from '@/lib/dashboard'

type GuildParams = Promise<{ locale: string; guildId: string }>

export async function generateMetadata({ params }: { params: GuildParams }) {
  const { guildId } = await params
  const locale = await getLocale(params)
  return pageMetadata({
    title: localize(locale, 'จัดการเซิร์ฟเวอร์', 'Server settings'),
    description: localize(locale, 'จัดการเพลง ห้อง เครดิต และทิกเก็ตในแดชบอร์ด Prism', 'Manage music, channels, credits, and tickets in the Prism dashboard.'),
    path: `/dashboard/${encodeURIComponent(guildId)}`, locale, index: false,
  })
}

function getSections(locale: Locale) {
  const t = (th: string, en: string) => localize(locale, th, en)
  return [
    { id: 'overview', label: t('ภาพรวมกิจกรรม', 'Activity overview'), icon: Activity },
    { id: 'decorator', label: t('จัดห้อง Discord', 'Organize Discord channels'), icon: LayoutGrid },
    { id: 'music', label: t('เพลงและ DJ Role', 'Music and DJ role'), icon: Headphones },
    { id: 'economy', label: t('เครดิต การ์ด และเลเวล', 'Credits, cards, and levels'), icon: Coins },
    { id: 'tickets', label: t('ทิกเก็ตและบันทึก', 'Tickets and activity log'), icon: Ticket },
    { id: 'embeds', label: t('ตัวแก้ Embed', 'Embed editor'), icon: MessageSquareText },
    { id: 'notifications', label: t('แจ้งเตือนไลฟ์', 'Live alerts'), icon: BellRing },
    { id: 'club', label: 'Prism Club', icon: Crown },
  ] as const
}

export default async function GuildDashboardPage({ params }: { params: GuildParams }) {
  const { guildId } = await params
  const locale = await getLocale(params)
  const t = (th: string, en: string) => localize(locale, th, en)
  const sections = getSections(locale)
  const data = await getDashboard(guildId, locale)
  const { selectedGuild, stats, settings, status } = data
  const preview = data.mode === 'preview'
  const inviteBase = data.inviteUrl ?? '/invite'
  const inviteUrl = selectedGuild && localizePath(preview ? inviteBase : `${inviteBase}?guild_id=${encodeURIComponent(selectedGuild.id)}`, locale)

  const dashboardReady = status === 'ready' && selectedGuild && stats && settings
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
    <GuildSection id="notifications" title={t('แจ้งเตือน Twitch ไลฟ์สด', 'Twitch live alerts')} description={t('ปรับข้อความ หัวข้อ รายละเอียด และสีของ Embed ด้วยพรีวิวสด', 'Customize the message, title, description and accent color with a live preview.')} icon={BellRing}>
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
          {data.loginUrl && <a href={localizePath(data.loginUrl, locale)} className="button button-primary mt-4 min-h-11"><LogIn size={16} aria-hidden="true" /> {t('เข้าสู่ระบบด้วย Discord', 'Sign in with Discord')}</a>}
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

      {!dashboardReady && !preview && (embedSection || notificationSection) && (
        <div className="mt-5 space-y-5">{embedSection}{notificationSection}</div>
      )}

      {dashboardReady && (
        <div className="grid min-w-0 gap-4 lg:grid-cols-[205px_minmax(0,1fr)] lg:gap-5">
          <nav aria-label={t('ส่วนต่าง ๆ ของแดชบอร์ด', 'Dashboard sections')} className={`panel ${styles.consolePanel} self-start p-2! lg:sticky lg:top-24 lg:p-3!`}>
            <ul className="grid grid-cols-2 gap-1 sm:grid-cols-3 lg:block lg:space-y-1">
              {sections.map(({ id, label, icon: Icon }) => (
                <li key={id}><a className="group flex min-h-11 items-center gap-2 rounded-lg border border-transparent px-2 py-2 text-sm font-medium text-zinc-200 transition-colors sm:px-3 hover:border-cyan-300/20 hover:bg-cyan-300/8 hover:text-white focus-visible:border-cyan-300/20 focus-visible:bg-cyan-300/8" href={`#${id}`}><Icon size={16} aria-hidden="true" className="shrink-0 text-indigo-300 group-hover:text-cyan-200 group-focus-visible:text-cyan-200" /> <span className="min-w-0 wrap-break-word">{label}</span></a></li>
              ))}
            </ul>
          </nav>
          <div className="min-w-0 space-y-5">
            <ActivityChart stats={stats} />
            <GuildSection id="decorator" title={t('จัดห้อง Discord', 'Organize Discord channels')} description={t('ลองเทียบห้องเดิมกับเทมเพลตไทยหรืออังกฤษ แล้วจำลองการสร้างซ้ำและคิวเปลี่ยนชื่อทุก 10 นาที', 'Compare your existing channels with a Thai or English template and simulate repeat runs and the 10-minute rename queue.')} icon={LayoutGrid}>
              <Decorator />
            </GuildSection>
            <GuildSection id="music" title={t('เพลงและ DJ Role', 'Music and DJ role')} description={t('กำหนดบทบาทผู้ควบคุมเพลง แล้วลองเล่น หยุด ข้าม และปรับระดับเสียงในเครื่องเล่นตัวอย่าง', 'Set the DJ role and try playback, skipping, and volume controls in the sample player.')} icon={Headphones}>
              <GuildSettings key={`${selectedGuild.id}:music`} guildId={selectedGuild.id} settings={settings} feature="music" preview={preview} />
              <MusicPlayer />
            </GuildSection>
            <GuildSection id="economy" title={t('เครดิต การ์ด และเลเวล', 'Credits, cards, and levels')} description={t('ดูคูลดาวน์และรางวัล ปรับ XP จากแชต และกำหนดบทบาทเมื่อสมาชิกถึงเลเวลที่ตั้งไว้', 'Review rewards and cooldowns, configure chat XP, and preview automatic roles.')} icon={Coins}>
              <GuildSettings key={`${selectedGuild.id}:economy`} guildId={selectedGuild.id} settings={settings} feature="economy" preview={preview} />
              <Link className="button min-h-11" href="/cards">{t('เปิดคลังการ์ด Prism', 'Open the Prism card codex')} <ArrowUpRight size={15} aria-hidden="true" /></Link>
            </GuildSection>
            <GuildSection id="tickets" title={t('ทิกเก็ตและบันทึก', 'Tickets and activity log')} description={t('ตั้งค่าบทบาททีมช่วยเหลือ ห้องบันทึกการดูแล และดูประวัติกิจกรรมของเซิร์ฟเวอร์', 'Review support role settings, configure the moderation log channel, and see recent server activity.')} icon={Ticket}>
              <GuildSettings key={`${selectedGuild.id}:tickets`} guildId={selectedGuild.id} settings={settings} feature="tickets" preview={preview} />
              <AuditList activity={stats.activity} locale={locale} />
              <TranscriptDemo />
            </GuildSection>
            {embedSection}
            {notificationSection}
            <ClubComparison locale={locale} />
          </div>
        </div>
      )}
    </DashboardShell>
  )
}

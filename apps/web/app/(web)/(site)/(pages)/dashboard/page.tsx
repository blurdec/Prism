import { redirect } from 'next/navigation'
import { pageMetadata } from '@/lib/site-metadata'
import Link from '@/components/i18n/link'
import { getLocale } from '@/lib/site-locale'
import { localize, localizePath } from '@/lib/i18n'
import { RetryButton } from '@/components/dashboard/retry-button'
import { DashboardNotice } from '@/components/dashboard/dashboard-shell'
import { ServerPicker } from '@/components/dashboard/server-picker'
import { getDashboard } from '@/lib/dashboard'
import { readInviteResult } from '@/lib/discord/invite-result'

export async function generateMetadata() {
  const locale = await getLocale()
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
  const locale = await getLocale()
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
    ? guilds.find(guild => guild.id === verifiedInvite.guildId && guild.botPresence === 'installed')
    : undefined
  // Signed-out visitors go to the concept's sign-in page, which returns here after Discord.
  if (status === 'signed-out' && loginUrl) redirect(localizePath(`/login?returnTo=${encodeURIComponent(embedView ? '/message-studio' : '/dashboard')}`, locale))
  const orderedGuilds = invitedGuild ? [invitedGuild, ...guilds.filter(guild => guild.id !== invitedGuild.id)] : guilds

  return (
    <main className="page"><div className="wrap">
      <div className="crumb"><Link href="/">{t('หน้าแรก', 'Home')}</Link><span>›</span><span>{t('แดชบอร์ด', 'Dashboard')}</span></div>
      <div className="ph1">
        <div>
          <p className="m">{embedView ? 'EMBED EDITOR' : 'ADMIN DASHBOARD'}</p>
          <h1>{embedView ? <>{t('ตัวแก้ ', 'Embed ')}<span>{t('Embed', 'editor')}</span></> : <>{t('จัดการ', 'Manage your ')}<span>{t('เซิร์ฟเวอร์', 'servers')}</span></>}</h1>
          <p className="lead">{embedView
            ? t('เลือกเซิร์ฟเวอร์เพื่อสร้าง บันทึก หรือส่ง Embed ผ่าน Prism', 'Choose a server to compose, save, or send an embed with Prism.')
            : t('เลือกเซิร์ฟเวอร์ที่มี Prism อยู่แล้วเพื่อเปิดแดชบอร์ด หรือเชิญ Prism เข้าเซิร์ฟเวอร์ที่คุณดูแล', 'Open a server that already has Prism, or invite Prism to another server you manage.')}</p>
        </div>
        {/* The signed-in account and Sign out live in the nav's account chip; repeating them here doubled them up. */}
        <a id="invite-bot" className="btn pri" href={inviteUrl}><svg><use href="#i-add" /></svg>{t('เชิญ Prism เข้า Discord', 'Add to Discord')}</a>
      </div>

      {invitationFailed && (
        <DashboardNotice title={t('ยืนยันการเชิญบอทไม่สำเร็จ', 'We couldn’t verify the invite')} error>
          <p>{t('เปิดหน้าการเชิญใน Discord อีกครั้ง', 'Reopen the invite in Discord and try again.')}</p>
          <a className="btn sm" href={inviteUrl}>{t('เชิญ Prism เข้า Discord', 'Invite Prism to Discord')}</a>
        </DashboardNotice>
      )}
      {invitedGuild ? (
        <DashboardNotice title={t('เชิญ Prism เข้าเซิร์ฟเวอร์แล้ว', 'Prism joined your server')}>
          <p className="[overflow-wrap:anywhere]">{invitedGuild.name}</p>
          <Link className="btn sm pri" href={`/dashboard/${invitedGuild.id}${embedView ? '?view=embeds' : ''}`}>{t('เปิดเซิร์ฟเวอร์ที่เชิญ', 'Open the server dashboard')}</Link>
        </DashboardNotice>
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
      {(query.auth === 'unavailable' || (status === 'signed-out' && !signInUrl)) && (
        <DashboardNotice title={t('ยังไม่เปิดเข้าสู่ระบบ Discord', 'Discord sign-in is unavailable')} error>
          <p>{t('ตอนนี้ยังเข้าสู่ระบบด้วย Discord ไม่ได้ ลองใหม่ภายหลัง', 'Discord sign-in is currently unavailable. Please try again later.')}</p>
        </DashboardNotice>
      )}
      {query.auth === 'failed' && <DashboardNotice title={t('เข้าสู่ระบบ Discord ไม่สำเร็จ', 'Discord sign-in failed')} error><p>{t('ลองเชื่อมต่อ Discord อีกครั้ง', 'Try signing in with Discord again.')}</p></DashboardNotice>}
      {status === 'error' && (
        <DashboardNotice title={data.errorKind === 'rate-limited' ? t('Discord จำกัดความถี่คำขอ', 'Discord is limiting requests')
          : data.errorKind === 'discord-unavailable' ? t('Discord ไม่ตอบสนองชั่วคราว', 'Discord is temporarily unavailable')
          : t('โหลดรายชื่อเซิร์ฟเวอร์ไม่สำเร็จ', 'Couldn’t load your servers')} error>
          <p>{data.error || t('การเชื่อมต่อขัดข้องชั่วคราว', 'The connection is temporarily unavailable.')}</p>
          <RetryButton retryAfter={data.retryAfter} label={t('ลองอีกครั้ง', 'Try again')}
            waitLabel={t('ลองได้ใน {seconds} วินาที', 'Try again in {seconds}s')} loadingLabel={t('กำลังโหลด…', 'Loading…')} />
        </DashboardNotice>
      )}
      {status === 'empty' && guilds.length === 0 && (
        <DashboardNotice title={t('ยังไม่มีเซิร์ฟเวอร์ที่จัดการได้', 'No servers to manage')}><p>{t('เข้าสู่ระบบด้วยบัญชีที่เป็นเจ้าของเซิร์ฟเวอร์ หรือขอสิทธิ์จัดการเซิร์ฟเวอร์จากทีมของคุณ', 'Sign in with an account that owns a server or ask your team for the Manage Server permission.')}</p></DashboardNotice>
      )}
      {guilds.length > 0 && (
        <ServerPicker guilds={orderedGuilds} locale={locale} inviteUrl={inviteUrl} embedView={embedView} invitedGuildId={invitedGuild?.id} />
      )}
      <p className="note" style={{ marginTop: 18 }}>
        {data.mode === 'preview' ? t('เซิร์ฟเวอร์เป็นข้อมูลตัวอย่าง', 'Servers are sample data.')
          : <>{t('ไม่เห็นเซิร์ฟเวอร์ของคุณ?', 'Missing a server?')} <a href={inviteUrl} className="underline">{t('เชิญ Prism เข้า Discord', 'Invite Prism to Discord')}</a></>}
      </p>
    </div></main>
  )
}

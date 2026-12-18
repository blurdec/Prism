import { Suspense } from 'react'
import { redirect } from 'next/navigation'
import { SettingsIndex } from '@/components/dashboard/settings-index'
import { AutoReactsPanel } from '@/components/dashboard/auto-reacts-panel'
import { DashboardSearch } from '@/components/dashboard/dashboard-search'
import { LiveOverview } from '@/components/dashboard/live-overview'
import { OverviewSnapshot } from '@/components/dashboard/overview-snapshot'
import { MemberInsights } from '@/components/dashboard/member-insights'
import { pageMetadata } from '@/lib/site-metadata'
import Link from '@/components/i18n/link'
import { localize, localizePath } from '@/lib/i18n'
import { getLocale } from '@/lib/site-locale'
import { ArrowUpRight, Cake, Dices, Handshake, Rocket, Rainbow, BadgeCheck, CalendarDays, ChevronDown, CirclePlay, ChartColumnIncreasing, ChartNoAxesCombined, Clock, ContactRound, Crown, DoorClosed, Fingerprint, Gavel, Gem, Gift, Hash, Headphones, History, House, LayoutGrid, ListFilter, LifeBuoy, ListChecks, LogIn, Mail, MessageCircleReply, MessageSquareText, MousePointerClick, Pin, Radio, ScrollText, Shield, ShieldAlert, ShieldCheck, ShieldX, Siren, Sparkles, Star, Tags, Terminal, Ticket, Timer, TrendingUp, UserCog, UserMinus, UserPlus, UsersRound, Vote, Zap, Route, SmilePlus, Store, Smile, CircleHelp, ClipboardPen, Wand2, Gauge, ShieldQuestion, Lightbulb } from 'lucide-react'
import { ActivityChart } from '@/components/dashboard/activity-chart'
import { MobileCollapse } from '@/components/dashboard/mobile-collapse'
import { DashboardNotice, FuiAvatar } from '@/components/dashboard/dashboard-shell'
import { DrawerControls } from '@/components/fui/fui-shell'
import { LanguageToggle } from '@/components/i18n/language-toggle'
import { RetryButton } from '@/components/dashboard/retry-button'
import styles from '@/components/dashboard/dashboard.module.css'
import { ActivityLog } from '@/components/dashboard/activity-log'
import type { ActivityQuery } from '@/lib/dashboard/activity-filters'
import { ClubComparison, GuildSection } from '@/components/dashboard/guild-details'
import { EmbedEditor } from '@/components/dashboard/embed-editor'
import { FeatureLibrary } from '@/components/dashboard/feature-library'
import { dashboardFeatureGroups } from '@/components/dashboard/feature-library-data'
import { GuildSettings } from '@/components/dashboard/guild-settings'
import { NotificationEditor } from '@/components/dashboard/notification-editor'
import { ButtonRoleEditor } from '@/components/dashboard/button-role-editor'
import { ModerationActions } from '@/components/dashboard/moderation-actions'
import { SafetyEditor } from '@/components/dashboard/safety-editor'
import { CasesPanel } from '@/components/dashboard/cases-panel'
import { AutoModEditor } from '@/components/dashboard/automod-editor'
import { ChannelAccessCheck } from '@/components/dashboard/channel-access-check'
import { NeedsAttention, OverviewActivity, PermissionAudit } from '@/components/dashboard/overview-cards'
import { ReadinessReport } from '@/components/dashboard/readiness-report'
import { CommunitySummary } from '@/components/dashboard/community-summary'
import { ServerSetupWizard } from '@/components/dashboard/server-setup-wizard'
import { RequestComposer } from '@/components/dashboard/request-composer'
import { CommandDirectory } from '@/components/commands/command-directory'
import { ServerDirectory } from '@/components/dashboard/server-directory'
import { LegacyDashboardLink } from '@/components/dashboard/legacy-dashboard-link'
import { getDashboard } from '@/lib/dashboard'
import type { StaffModule } from '@/lib/community/settings'
import { GreetingEditor } from '@/components/dashboard/greeting-editor'
import { isGreetingKind } from '@/lib/greetings/template'
import { InviteTrackingPanel } from '@/components/dashboard/invite-tracking-panel'
import { ReactionsPanel } from '@/components/dashboard/reactions-panel'
import { DiscordCountersPanel } from '@/components/dashboard/discord-counters-panel'
import { HoneypotPanel } from '@/components/dashboard/honeypot-panel'
import { SuggestionsPanel } from '@/components/dashboard/suggestions-panel'
import { FormsPanel } from '@/components/dashboard/forms-panel'
import { MusicControlsPanel } from '@/components/dashboard/music-controls-panel'
import { FaqPanel } from '@/components/dashboard/faq-panel'
import { ShopStatusPanel } from '@/components/dashboard/shop-status-panel'
import { VoiceRoulettePanelEditor } from '@/components/dashboard/voice-roulette-panel'
import { PartnersPanel } from '@/components/dashboard/partners-panel'
import { BirthdaysPanel } from '@/components/dashboard/birthdays-panel'
import { InviteInsightsPanel, TicketInsightsPanel } from '@/components/dashboard/insight-panels'
import { TicketsPanel } from '@/components/dashboard/tickets-panel'
import { CommunityPanel } from '@/components/dashboard/community-panel'
import { LevelsPanel } from '@/components/dashboard/levels-panel'
import { SpectrumGoalsPanel } from '@/components/dashboard/spectrum-goals-panel'
import { BotProfileEditor } from '@/components/dashboard/bot-profile-editor'
import { StickyEditor } from '@/components/dashboard/sticky-editor'
import { AutomationPanel } from '@/components/dashboard/automation-panel'
import { ShardsPanel } from '@/components/dashboard/shards-panel'
import { ProfilesPanel } from '@/components/dashboard/profiles-panel'
import { ChambersPanel } from '@/components/dashboard/chambers-panel'
import { ServerToolsPanel } from '@/components/dashboard/server-tools-panel'
import { StaffPanel } from '@/components/dashboard/staff-panel'
import { BackupPanel } from '@/components/dashboard/backup-panel'
import { AntiNukePanel } from '@/components/dashboard/anti-nuke-panel'
import { DashboardTabs } from '@/components/dashboard/dashboard-tabs'

type GuildParams = Promise<{ guildId: string }>

export async function generateMetadata({ params }: { params: GuildParams }) {
  const { guildId } = await params
  const locale = await getLocale()
  return pageMetadata({
    title: localize(locale, 'จัดการเซิร์ฟเวอร์', 'Server settings'),
    description: localize(locale, 'จัดการเพลง ห้อง เครดิต และทิกเก็ตในแดชบอร์ด Prism', 'Manage music, channels, credits, and tickets in the Prism dashboard.'),
    path: `/dashboard/${encodeURIComponent(guildId)}`, locale, index: false,
  })
}

const groups = [
  { title: 'Server', items: [
    { id: 'overview', label: 'Overview', icon: House },
    { id: 'all-settings', label: 'All settings', icon: ListFilter },
    { id: 'analytics', label: 'Analytics & insights', icon: ChartNoAxesCombined },
    { id: 'setup', label: 'Setup & permissions', icon: Shield },
    { id: 'server-setup', label: 'Server setup', icon: Wand2 },
    { id: 'bot-profile', label: 'Bot profile', icon: ContactRound },
    { id: 'features', label: 'Feature library', icon: LayoutGrid },
    { id: 'channels', label: 'Discord channels', icon: Hash },
    { id: 'discord-counters', label: 'Discord counters', icon: Gauge },
    { id: 'roles', label: 'Discord roles', icon: Tags },
    { id: 'button-roles', label: 'Button roles', icon: MousePointerClick },
    { id: 'reaction-roles', label: 'Reactions & roles', icon: SmilePlus },
    { id: 'activity', label: 'Activity log', icon: History },
    { id: 'staff', label: 'Staff & managers', icon: UsersRound },
  ] },
  { title: 'Moderation', items: [
    { id: 'anti-spam', label: 'Anti-spam', icon: ShieldAlert },
    { id: 'raid', label: 'Raid protection', icon: Siren },
    { id: 'member-actions', label: 'Member actions', icon: UserCog },
    { id: 'cases', label: 'Moderation cases', icon: Gavel },
    { id: 'immunity', label: 'Protected roles', icon: ShieldCheck },
    { id: 'server-logs', label: 'Server logs', icon: ScrollText },
    { id: 'anti-nuke', label: 'Anti-nuke', icon: ShieldX },
    { id: 'honeypot', label: 'Honeypot alerts', icon: ShieldQuestion },
  ] },
  { title: 'Welcome & Goodbye', items: [
    { id: 'invite-tracking', label: 'Invites', icon: Route },
    { id: 'verification', label: 'Verification', icon: Fingerprint },
    { id: 'welcome', label: 'Welcome messages', icon: UserPlus },
    { id: 'goodbye', label: 'Goodbye messages', icon: UserMinus },
    { id: 'welcome-dm', label: 'Welcome DMs', icon: Mail },
    { id: 'boost', label: 'Boost thank-you', icon: Rocket },
    { id: 'join-roles', label: 'Refract · Auto roles', icon: Sparkles },
  ] },
  { title: 'Live', items: [
    { id: 'notifications', label: 'Live alerts & embeds', icon: Radio },
    { id: 'embeds', label: 'Announcements', icon: MessageSquareText },
    { id: 'shop-status', label: 'Shop status', icon: Store },
  ] },
  { title: 'Tools', items: [
    { id: 'commands', label: 'Command guide', icon: Terminal },
    { id: 'request-composer', label: 'Request composer', icon: ClipboardPen },
    { id: 'discord-faq', label: 'Discord FAQ', icon: CircleHelp },
    { id: 'starboard', label: 'Starboard', icon: Star },
    { id: 'auto-reacts', label: 'Auto reaction', icon: Smile },
    { id: 'scheduled', label: 'Scheduled messages & reminders', icon: Clock },
    { id: 'auto-delete', label: 'Auto delete & slowmode', icon: Timer },
  ] },
  { title: 'Community', items: [
    { id: 'music', label: 'Music settings', icon: Headphones },
    { id: 'music-player', label: 'Live player', icon: CirclePlay },
    { id: 'tickets', label: 'Ticket settings', icon: Ticket },
    { id: 'ticket-panels', label: 'Ticket panels', icon: LifeBuoy },
    { id: 'ticket-history', label: 'Ticket history', icon: ListChecks },
    { id: 'ticket-insights', label: 'Ticket analytics', icon: ChartColumnIncreasing },
    { id: 'levels', label: 'Light · Levels', icon: TrendingUp },
    { id: 'spectrum-goals', label: 'Spectrum & goals', icon: Rainbow },
    { id: 'events', label: 'Events', icon: CalendarDays },
    { id: 'polls', label: 'Polls', icon: Vote },
    { id: 'suggestions', label: 'Suggestions', icon: Lightbulb },
    { id: 'giveaways', label: 'Giveaways', icon: Gift },
    { id: 'custom-commands', label: 'Rays · Custom commands', icon: Zap },
    { id: 'autoresponders', label: 'Rays · Autoresponders', icon: MessageCircleReply },
    { id: 'shards', label: 'Shards', icon: Gem },
    { id: 'profiles', label: 'Profiles & Facets', icon: BadgeCheck },
    { id: 'chambers', label: 'Chambers', icon: DoorClosed },
    { id: 'voice-roulette', label: 'Random voice panel', icon: Dices },
    { id: 'partners', label: 'Partners', icon: Handshake },
    { id: 'birthdays', label: 'Birthdays & timed roles', icon: Cake },
    { id: 'sticky-messages', label: 'Sticky messages', icon: Pin },
    { id: 'club', label: 'Prism Club', icon: Crown },
  ] },
] as const

type Section = (typeof groups)[number]['items'][number]
const sections: Section[] = groups.flatMap(group => [...group.items] as Section[])
const featureTitles = new Map(dashboardFeatureGroups.flatMap(group =>
  group.features.flatMap(feature => feature.view ? [[feature.view, feature.title] as const] : []),
))

// The sidebar: related views share one page and switch with tabs. Every view keeps its own ?view= link.
const pages: { title: string; items: { label: string; icon: typeof House; tabs: Section['id'][] }[] }[] = [
  { title: 'Server', items: [
    { label: 'Overview', icon: House, tabs: ['overview'] },
    { label: 'All settings', icon: ListFilter, tabs: ['all-settings'] },
    { label: 'Setup & permissions', icon: Shield, tabs: ['setup', 'channels', 'roles'] },
    { label: 'Server setup', icon: Wand2, tabs: ['server-setup'] },
    { label: 'Activity log', icon: History, tabs: ['activity'] },
    { label: 'Staff & managers', icon: UsersRound, tabs: ['staff'] },
    { label: 'Bot profile', icon: ContactRound, tabs: ['bot-profile'] },
  ] },
  { title: 'Moderation', items: [
    { label: 'Verification', icon: Fingerprint, tabs: ['verification'] },
    { label: 'Protection', icon: ShieldAlert, tabs: ['anti-spam', 'raid', 'anti-nuke', 'honeypot', 'immunity'] },
    { label: 'Cases & actions', icon: Gavel, tabs: ['cases', 'member-actions'] },
    { label: 'Server logs', icon: ScrollText, tabs: ['server-logs'] },
  ] },
  { title: 'Support', items: [
    { label: 'Tickets', icon: Ticket, tabs: ['tickets', 'ticket-panels', 'ticket-history', 'ticket-insights'] },
  ] },
  { title: 'Community', items: [
    { label: 'Roles', icon: Tags, tabs: ['join-roles', 'button-roles', 'reaction-roles'] },
    { label: 'Birthdays & timed roles', icon: Cake, tabs: ['birthdays'] },
    { label: 'Chambers', icon: DoorClosed, tabs: ['chambers', 'voice-roulette'] },
    { label: 'Starboard', icon: Star, tabs: ['starboard'] },
    { label: 'Shards', icon: Gem, tabs: ['shards'] },
    { label: 'Profiles & Facets', icon: BadgeCheck, tabs: ['profiles'] },
    { label: 'Prism Club', icon: Crown, tabs: ['club'] },
  ] },
  { title: 'Growth', items: [
    { label: 'Analytics & insights', icon: ChartNoAxesCombined, tabs: ['analytics', 'discord-counters'] },
    { label: 'Invites', icon: Route, tabs: ['invite-tracking'] },
    { label: 'Partners', icon: Handshake, tabs: ['partners'] },
    { label: 'Levels', icon: TrendingUp, tabs: ['levels'] },
    { label: 'Spectrum & goals', icon: Rainbow, tabs: ['spectrum-goals'] },
  ] },
  { title: 'Messages', items: [
    { label: 'Welcome & goodbye', icon: UserPlus, tabs: ['welcome', 'goodbye', 'welcome-dm', 'boost'] },
    { label: 'Announcements', icon: MessageSquareText, tabs: ['embeds'] },
    { label: 'Live alerts', icon: Radio, tabs: ['notifications'] },
    { label: 'Commands & replies', icon: Zap, tabs: ['custom-commands', 'autoresponders'] },
    { label: 'Message tools', icon: Clock, tabs: ['scheduled', 'sticky-messages', 'auto-reacts', 'auto-delete'] },
    { label: 'Shop status', icon: Store, tabs: ['shop-status'] },
  ] },
  { title: 'Engagement', items: [
    { label: 'Events & polls', icon: CalendarDays, tabs: ['events', 'polls', 'suggestions', 'giveaways'] },
  ] },
  { title: 'Voice & audio', items: [
    { label: 'Music', icon: Headphones, tabs: ['music-player', 'music'] },
  ] },
  { title: 'Help', items: [
    { label: 'Guides', icon: CircleHelp, tabs: ['commands', 'discord-faq', 'request-composer', 'features'] },
  ] },
]
// Short names for tabs where the view's own label repeats its page.
const tabLabels: Partial<Record<Section['id'], string>> = {
  overview: 'Summary', analytics: 'Analytics', setup: 'Permissions', channels: 'Channels', roles: 'Discord roles',
  'server-setup': 'Templates', 'discord-counters': 'Counters', 'anti-spam': 'Anti-spam', raid: 'Raids', 'anti-nuke': 'Anti-nuke',
  honeypot: 'Honeypot', immunity: 'Protected roles', cases: 'Cases', 'member-actions': 'Member actions', welcome: 'Welcome',
  goodbye: 'Goodbye', 'welcome-dm': 'Welcome DM', boost: 'Boost', 'join-roles': 'Auto roles', 'button-roles': 'Button roles',
  'reaction-roles': 'Reaction roles', tickets: 'Settings', 'ticket-panels': 'Panels', 'ticket-history': 'History', 'ticket-insights': 'Analytics', 'custom-commands': 'Custom commands',
  autoresponders: 'Autoresponders', embeds: 'Announcements', 'shop-status': 'Shop status', scheduled: 'Scheduled',
  'sticky-messages': 'Sticky', 'auto-delete': 'Auto delete', starboard: 'Starboard', commands: 'Commands',
  'discord-faq': 'Discord FAQ', 'request-composer': 'Request composer', features: 'Feature library', 'bot-profile': 'Bot profile',
}

// Thai names for the sidebar, tabs and titles; English stays the source label (and the ?view= ids never change).
const thaiLabels: Record<string, string> = {
  Customization: 'ปรับแต่ง', Support: 'ซัพพอร์ต', Growth: 'การเติบโต', Engagement: 'กิจกรรม',
  'Voice & audio': 'เสียงและเพลง', 'Music settings': 'ตั้งค่าเพลง', 'Live player': 'ห้องเพลง',
  'All settings': 'ตั้งค่าทั้งหมด', 'Ticket settings': 'ตั้งค่าทิกเก็ต', 'Ticket panels': 'แผงเปิดทิกเก็ต',
  'Ticket history': 'ประวัติทิกเก็ต', 'Auto reaction': 'รีแอคชันอัตโนมัติ',
  Settings: 'ตั้งค่า', Panels: 'แผงเปิดทิกเก็ต', History: 'ประวัติ',
"Server": "เซิร์ฟเวอร์","Moderation": "ดูแลความปลอดภัย","Members": "สมาชิก","Community": "ชุมชน","Messages": "ข้อความ","Help": "ช่วยเหลือ","Overview": "ภาพรวม","Setup & permissions": "ตั้งค่าและสิทธิ์","Server setup": "จัดโครงเซิร์ฟเวอร์","Activity log": "บันทึกกิจกรรม","Staff & managers": "ทีมงานและผู้จัดการ","Protection": "การป้องกัน","Cases & actions": "เคสและการลงโทษ","Server logs": "บันทึกเซิร์ฟเวอร์","Welcome & goodbye": "ต้อนรับและอำลา","Roles": "ยศ","Verification": "ยืนยันตัวตน","Invites": "คำเชิญ","Music": "เพลง","Tickets": "ทิกเก็ต","Levels": "เลเวล","Events & polls": "อีเวนต์และโพล","Commands & replies": "คำสั่งและตอบกลับ","Shards": "Shards","Profiles & Facets": "โปรไฟล์และ Facets","Chambers": "Chambers","Random voice panel": "ปุ่มสุ่มลงห้องเสียง","Partners": "พาร์ทเนอร์","Birthdays & timed roles": "วันเกิดและยศชั่วคราว","Prism Club": "Prism Club","Live alerts": "แจ้งเตือนไลฟ์","Announcements": "ประกาศ","Message tools": "เครื่องมือข้อความ","Guides": "คู่มือ","Analytics & insights": "สถิติและข้อมูลเชิงลึก","Bot profile": "โปรไฟล์บอท","Feature library": "คลังฟีเจอร์","Discord channels": "ห้อง Discord","Discord counters": "ตัวนับ Discord","Discord roles": "ยศ Discord","Button roles": "ยศจากปุ่ม","Reactions & roles": "รีแอคชันและยศ","Anti-spam": "กันสแปม","Raid protection": "กันเรด","Member actions": "จัดการสมาชิก","Moderation cases": "เคสการลงโทษ","Protected roles": "ยศที่ได้รับการยกเว้น","Anti-nuke": "กันการทำลายเซิร์ฟเวอร์","Honeypot alerts": "กับดักบอท","Welcome messages": "ข้อความต้อนรับ","Goodbye messages": "ข้อความอำลา","Welcome DMs": "DM ต้อนรับ","Boost thank-you": "ขอบคุณคนบูสต์","Boost": "บูสต์","Refract · Auto roles": "Refract · ยศอัตโนมัติ","Live alerts & embeds": "แจ้งเตือนไลฟ์และ Embed","Announcement embeds": "Embed ประกาศ","Shop status": "สถานะร้าน","Command guide": "คู่มือคำสั่ง","Request composer": "ตัวช่วยเขียนคำขอ","Discord FAQ": "FAQ ใน Discord","Starboard": "Starboard","Scheduled messages & reminders": "ข้อความตั้งเวลาและการเตือน","Auto delete & slowmode": "ลบอัตโนมัติและ Slowmode","Ticket analytics": "สถิติทิกเก็ต","Light · Levels": "Light · เลเวล","Spectrum & goals": "สเปกตรัมและเป้าหมาย","Events": "อีเวนต์","Polls": "โพล","Suggestions": "ข้อเสนอแนะ","Giveaways": "กิฟอะเวย์","Rays · Custom commands": "Rays · คำสั่งกำหนดเอง","Rays · Autoresponders": "Rays · ตอบกลับอัตโนมัติ","Sticky messages": "ข้อความปักหมุด","Summary": "สรุป","Analytics": "สถิติ","Permissions": "สิทธิ์","Channels": "ห้อง","Templates": "เทมเพลต","Counters": "ตัวนับ","Raids": "เรด","Honeypot": "กับดักบอท","Cases": "เคส","Welcome": "ต้อนรับ","Goodbye": "อำลา","Welcome DM": "DM ต้อนรับ","Auto roles": "ยศอัตโนมัติ","Reaction roles": "ยศจากรีแอคชัน","Custom commands": "คำสั่งกำหนดเอง","Autoresponders": "ตอบกลับอัตโนมัติ","Embed editor": "ตัวแก้ Embed","Scheduled": "ตั้งเวลา","Sticky": "ปักหมุด","Auto delete": "ลบอัตโนมัติ","Commands": "คำสั่ง"}

// Views a Prism Manager role can open (Wave 3 staff management), by staff module.
const managerViews: Record<string, StaffModule> = {
  tickets: 'tickets', 'ticket-panels': 'tickets', 'ticket-history': 'tickets', levels: 'levels', 'spectrum-goals': 'levels', events: 'community', polls: 'community', giveaways: 'community',
  'custom-commands': 'automation', autoresponders: 'automation', cases: 'cases', shards: 'shards', profiles: 'profiles',
  chambers: 'chambers', 'voice-roulette': 'chambers', partners: 'community', birthdays: 'community', starboard: 'starboard', scheduled: 'scheduled', 'auto-delete': 'autoDelete',
}

export default async function GuildDashboardPage({ params, searchParams }: { params: GuildParams; searchParams: Promise<ActivityQuery> }) {
  const [{ guildId }, query] = await Promise.all([params, searchParams])
  const { view: request, tab } = query
  if (request === 'invite-insights') redirect('/dashboard/' + encodeURIComponent(guildId) + '?view=invite-tracking&tab=links')
  if (request === 'decorator') redirect('/dashboard/' + encodeURIComponent(guildId) + '?view=server-setup')
  if (request === 'economy') redirect('/dashboard/' + encodeURIComponent(guildId) + '?view=shards')
  const requested: Section = sections.find(section => section.id === request) ?? groups[0].items[0]
  const needsDatabase = ['overview', 'analytics', 'music'].includes(requested.id)
  const locale = await getLocale()
  const t = (th: string, en: string) => localize(locale, th, en)
  const L = (label: string) => locale === 'th' ? thaiLabels[label] ?? label : label
  const data = await getDashboard(guildId, locale, needsDatabase)
  // Managers see only the modules their role grants; admins see everything.
  const granted = data.managerModules ?? null
  const visible = (id: string) => !granted || (id === 'all-settings'
    ? granted.length > 0
    : id in managerViews && granted.includes(managerViews[id]!))
  const shownSections = sections.filter(section => visible(section.id))
  const searchSections = shownSections.map(({ id, label }) => ({
    view: id, label: L(label), keywords: `${label} ${featureTitles.get(id) ?? ''}`,
  }))
  const active: Section = visible(requested.id) ? requested : shownSections[0] ?? requested
  const shownPages = pages.map(group => ({ ...group, items: group.items.map(page => ({ ...page, tabs: page.tabs.filter(visible) }))
    .filter(page => page.tabs.length) })).filter(group => group.items.length)
  const activeGroup = shownPages.find(group => group.items.some(page => page.tabs.includes(active.id)))
  const activePage = activeGroup?.items.find(page => page.tabs.includes(active.id))
  const { selectedGuild, stats, settings, status } = data
  const preview = data.mode === 'preview'
  const serverPath = `/dashboard/${guildId}`
  const viewLink = (id: string) => `${serverPath}?view=${id}`
  const closedTickets = active.id === 'ticket-history' && tab === 'closed'
  const embedSection = selectedGuild && data.viewer && (
    <GuildSection primary id="embeds" title={t('ประกาศ', 'Announcements')} description={t('ทำการ์ดแจ้งข่าว โปรโมชัน หรือสินค้าเข้าใหม่สำหรับห้อง Discord', 'Create a Discord card for news, a promotion, or a product restock.')}>
      {preview ? (
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="muted max-w-md text-sm">{t('เข้าสู่ระบบด้วยบัญชี Discord ของคุณ แล้วเลือกเซิร์ฟเวอร์ที่คุณมีสิทธิ์จัดการเพื่อเขียนประกาศ', 'Sign in with your Discord account and choose a server you can manage to write announcements.')}</p>
          <a href={localizePath('/api/auth/discord', locale)} className="button button-primary"><LogIn size={16} aria-hidden="true" />{t('เข้าสู่ระบบด้วย Discord', 'Sign in with Discord')}</a>
        </div>
      ) : <EmbedEditor key={selectedGuild.id} guildId={selectedGuild.id} guildName={selectedGuild.name} />}
    </GuildSection>
  )
  const notificationSection = selectedGuild && data.viewer && (
    <GuildSection primary id="notifications" title={t('แจ้งเตือนไลฟ์หลายแพลตฟอร์ม', 'Live alerts')} description={t('ติดตาม Twitch, YouTube, TikTok หรือฟีด RSS แล้วเขียนข้อความแจ้งเตือน', 'Track Twitch, YouTube, TikTok, or an RSS feed and write the notification for Discord.')}>
      <NotificationEditor key={selectedGuild.id} guildId={selectedGuild.id} preview={preview} />
    </GuildSection>
  )

  const errorTitle = data.errorKind === 'rate-limited' ? t('Discord จำกัดความถี่คำขอ', 'Discord is limiting requests')
    : data.errorKind === 'discord-unavailable' ? t('Discord ไม่ตอบสนองชั่วคราว', 'Discord is temporarily unavailable')
    : data.errorKind === 'database' ? t('โหลดข้อมูลจากฐานข้อมูลไม่สำเร็จ', 'Couldn’t load server data')
    : t('ตรวจสอบสิทธิ์ไม่สำเร็จ', 'Couldn’t verify your permissions')
  const retry = <RetryButton retryAfter={data.retryAfter} label={t('ลองอีกครั้ง', 'Try again')}
    waitLabel={t('ลองได้ใน {seconds} วินาที', 'Try again in {seconds}s')} loadingLabel={t('กำลังโหลด…', 'Loading…')} />

  if (!selectedGuild || !data.viewer) {
    if (status === 'signed-out' && data.loginUrl) {
      const returnTo = active.id === 'overview' ? serverPath : viewLink(active.id)
      redirect(localizePath(`/login?returnTo=${encodeURIComponent(returnTo + (closedTickets ? '&tab=closed' : ''))}`, locale))
    }
    return (
      <main id="main-content" tabIndex={-1} className="page"><div className="wrap">
        <div className="crumb"><Link href="/">{t('หน้าแรก', 'Home')}</Link><span>›</span><Link href="/dashboard">{t('แดชบอร์ดแอดมิน', 'Admin dashboard')}</Link></div>
        <h1 className="sr-only">{t('แดชบอร์ด Prism', 'Prism dashboard')}</h1>
        {status === 'signed-out' && <DashboardNotice title={t('ยังไม่เปิดเข้าสู่ระบบ Discord', 'Discord sign-in is unavailable')} error>
          <p>{t('ตอนนี้ยังเข้าสู่ระบบด้วย Discord ไม่ได้ ลองใหม่ภายหลัง', 'Discord sign-in is currently unavailable. Please try again later.')}</p>
        </DashboardNotice>}
        {status === 'forbidden' && <DashboardNotice title={t('เปิดเซิร์ฟเวอร์นี้ไม่ได้', 'This server isn’t available')} error>
          <p>{t('เลือกเซิร์ฟเวอร์จากรายการที่คุณมีสิทธิ์จัดการ', 'Choose a server from the list of servers you manage.')}</p>
          <Link className="btn sm" href="/dashboard">{t('เซิร์ฟเวอร์ทั้งหมด', 'All servers')}</Link>
        </DashboardNotice>}
        {status === 'error' && <DashboardNotice title={errorTitle} error>
          <p>{data.error || t('การเชื่อมต่อขัดข้องชั่วคราว', 'The connection is temporarily unavailable.')}</p>
          {retry}
        </DashboardNotice>}
      </div></main>
    )
  }

  const switchIcon = selectedGuild.iconUrl ? { background: `center/cover url(${JSON.stringify(selectedGuild.iconUrl)})` } : undefined
  const serverSwitch = (variant: 'sws' | 'swb') => (
    <Link href="/dashboard" className={`sw ${variant}`} title={selectedGuild.name}>
      <span className="ic" style={switchIcon} aria-hidden="true">{!switchIcon && <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6"><rect x="4" y="4" width="16" height="7" rx="2" /><rect x="4" y="13" width="16" height="7" rx="2" /></svg>}</span>
      <span className="swt min-w-0"><b className="truncate">{selectedGuild.name}</b><span>{t('เปลี่ยนเซิร์ฟเวอร์', 'Switch server')}</span></span>
      <svg className="ud" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true"><path d="M8 9l4-4 4 4M8 15l4 4 4-4" /></svg>
    </Link>
  )
  const tabs = activePage && activePage.tabs.length > 1 && (
    <DashboardTabs label={t(`แท็บ${L(activePage.label)}`, activePage.label + ' tabs')} active={active.id} tabs={activePage.tabs.map(id => ({
      id, href: viewLink(id), label: L(tabLabels[id] ?? sections.find(section => section.id === id)?.label ?? id),
    }))} />
  )

  return (
    <div className="app">
      <DrawerControls />
      <LegacyDashboardLink path={serverPath} views={shownSections.map(item => item.id)} />
      <aside className="side" id="side" aria-label={t('แดชบอร์ด', 'Dashboard')}>
        <div className="shd">
          <Link className="logo" href="/"><svg className="lt" role="img" aria-label="Prism"><use href="#i-wm" /></svg></Link>
          <button className="ib sx" type="button" id="sclose" aria-label={t('ปิดเมนู', 'Close menu')}><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18" /></svg></button>
        </div>
        <div className="swwrap">{serverSwitch('sws')}</div>
        <nav className="sg" aria-label={t('ส่วนของแดชบอร์ด', 'Dashboard sections')}>
          {shownPages.map(group => (
            <details key={group === activeGroup ? group.title + active.id : group.title} className="fui-nav-group" open={group === activeGroup || group.title === 'Server'}>
              <summary>{L(group.title)}<ChevronDown size={14} aria-hidden /></summary>
              {group.items.map(({ label, icon: Icon, tabs: pageTabs }) => {
                const on = pageTabs.includes(active.id)
                return <Link key={label} href={viewLink(pageTabs[0]!)} prefetch={false} className={on ? 'on' : undefined} aria-current={on ? 'page' : undefined}>
                  <Icon strokeWidth={1.6} aria-hidden />{L(label)}
                </Link>
              })}
            </details>
          ))}
        </nav>
        {!preview && <div className="sft">
          <FuiAvatar viewer={data.viewer} />
          <b className="truncate" title={data.viewer.name}>{data.viewer.name}</b>
          <span className="sp" />
          <LanguageToggle className="sbt" />
          <form method="post" action={localizePath('/api/auth/logout', locale)} style={{ display: 'contents' }}>
            <button className="sbt" type="submit"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true"><path d="M15 4h3a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2h-3M10 8l-4 4 4 4M6 12h10" /></svg>{t('ออกจากระบบ', 'Log out')}</button>
          </form>
        </div>}
      </aside>
      <div className="scrim" id="scrim" />
      <div className="main">
        <div className={preview ? "bar2" : "bar2 fui-mobile-server-bar"}>
          <button className="ib burger" type="button" id="sopen" aria-label={t('เปิดเมนู', 'Open menu')} aria-controls="side" aria-expanded="false"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true"><path d="M4 7h16M4 12h16M4 17h16" /></svg></button>
          {serverSwitch('swb')}
          {preview && <span className="chip mu live">{t('ข้อมูลตัวอย่าง', 'Sample data')}</span>}
        </div>
      <main id="main-content" tabIndex={-1} className="content">
        <header className="ttl fui-dashboard-title">
          <div className="min-w-0">
            {activeGroup && <p className="eb">{L(activeGroup.title)}</p>}
            <h1>{L(activePage?.label ?? active.label)}</h1>
          </div>
          {active.id !== 'all-settings' && <DashboardSearch serverPath={serverPath}
            sections={searchSections} />}
        </header>
        {tabs}
        {status === 'error' && <p className="mb-4 rounded-lg border border-rose-400/25 bg-rose-500/10 px-3 py-2 text-sm text-rose-100" role="alert">
          {data.error || t('การเชื่อมต่อขัดข้องชั่วคราว', 'The connection is temporarily unavailable.')}{' '}
          <RetryButton retryAfter={data.retryAfter} className="ms-1 inline-flex min-h-11 items-center gap-1.5 underline disabled:no-underline disabled:opacity-70"
            label={t('ลองอีกครั้ง', 'Try again')} waitLabel={t('ลองได้ใน {seconds} วินาที', 'Try again in {seconds}s')} loadingLabel={t('กำลังโหลด…', 'Loading…')} />
        </p>}
        {(active.id === 'channels' || active.id === 'roles') && (
          <GuildSection primary id={active.id} title={L(active.label)}
            description={active.id === 'channels' ? 'Find channels Prism and your account can see.' : 'Inspect roles configured in Discord.'}>
            <ServerDirectory guildId={selectedGuild.id} viewerId={data.viewer.id} view={active.id} />
          </GuildSection>
        )}
        {(active.id === 'overview' || active.id === 'analytics') && (
          <div className="min-w-0 space-y-5">
            {active.id === 'overview' ? <Suspense fallback={<p className={styles.placeholder} role="status">{t('กำลังโหลดภาพรวมเซิร์ฟเวอร์…', 'Loading the server at a glance…')}</p>}>
              <OverviewSnapshot guildId={selectedGuild.id} viewerId={data.viewer.id} serverPath={serverPath} locale={locale} />
            </Suspense> : <Suspense fallback={<p className={styles.placeholder} role="status">Checking whether Prism is connected to Discord…</p>}>
              <LiveOverview guildId={selectedGuild.id} viewerId={data.viewer.id} serverPath={serverPath} analytics />
            </Suspense>}
            {active.id === 'overview' && <Suspense fallback={<p className={styles.placeholder} role="status">Checking what needs attention…</p>}>
              <NeedsAttention guildId={selectedGuild.id} viewerId={data.viewer.id} serverPath={serverPath} />
            </Suspense>}
            {active.id === 'overview' && <>
              <Suspense fallback={<p className={styles.placeholder} role="status">Loading recent changes and alert deliveries…</p>}>
                <OverviewActivity data={data} serverPath={serverPath} />
              </Suspense>
              <GuildSection id="community-summary" title={t('สรุปชุมชนด้วย AI', 'AI community summary')} compact
                description={t('สรุปกิจกรรมรายสัปดาห์จากตัวเลขรวมของเซิร์ฟเวอร์', 'A weekly read-out of the server’s activity from its totals.')}>
                <CommunitySummary guildId={selectedGuild.id} locale={locale} />
              </GuildSection>
            </>}
            <Suspense fallback={<p className={styles.placeholder} role="status">Loading member activity…</p>}>
              <MemberInsights guildId={selectedGuild.id} compact={active.id === 'overview'} />
            </Suspense>
            {stats && (active.id === 'overview' ? <div className={styles.mobileCard}>
              <MobileCollapse label="activity overview" summary={<span className="font-semibold">Activity overview <span className="muted font-normal">· last 7 days</span></span>}>
                <ActivityChart stats={stats} />
              </MobileCollapse>
            </div> : <ActivityChart stats={stats} />)}
            {active.id === 'analytics' && <p className={styles.placeholder}>
              Message counts, active channels and members, command usage, and voice duration are unavailable until those events are collected.
            </p>}
          </div>
        )}
        {active.id === 'all-settings' && (
          <SettingsIndex locale={locale} groups={shownPages.map(group => ({
            label: L(group.title),
            items: group.items.flatMap(page => page.tabs.flatMap(id => {
              const section = searchSections.find(item => item.view === id)
              if (!section || id === 'all-settings') return []
              return [{ href: viewLink(id), label: section.label, keywords: section.keywords }]
            })),
          }))} />
        )}
        {active.id === 'features' && (
          <GuildSection primary id="features" title="Feature library" description="Find settings, integrations, and planned features for your server.">
            <FeatureLibrary serverPath={serverPath} />
          </GuildSection>
        )}
        {active.id === 'setup' && <GuildSection primary id="setup" title="Setup & permissions" description="Check what each module needs to go live, Prism’s roles and permissions, and where your account and Prism can send embeds.">
          <a href={`https://discord.com/channels/${selectedGuild.id}`} target="_blank" rel="noopener noreferrer" className="button">Open in Discord <ArrowUpRight size={15} aria-hidden /></a>
          {!preview && <Suspense fallback={<p className={styles.placeholder} role="status">Checking what each module needs…</p>}>
            <ReadinessReport guildId={selectedGuild.id} serverPath={serverPath} />
          </Suspense>}
          {!preview && <Suspense fallback={<p className={styles.placeholder} role="status">Checking roles and permissions…</p>}>
            <PermissionAudit guildId={selectedGuild.id} viewerId={data.viewer.id} />
          </Suspense>}
          {!preview && <ChannelAccessCheck guildId={selectedGuild.id} />}
        </GuildSection>}
        {active.id === 'activity' && <GuildSection primary id="activity" title="Activity log" description="Review recorded Prism events for this server.">
          {!preview && <Suspense fallback={<p role="status">Loading recorded activity…</p>}><ActivityLog guildId={selectedGuild.id} serverPath={serverPath} query={query} /></Suspense>}
        </GuildSection>}
        {active.id === 'request-composer' && <GuildSection primary id={active.id} title={L(active.label)}
          description="Prepare an order, support or payment request to copy into Discord.">
          <RequestComposer />
          <Link className="button min-h-11 w-fit" href="/docs/community-tools">Read the community tools guide</Link>
        </GuildSection>}
        {active.id === 'commands' && <GuildSection primary id="commands" title="Command guide" description="Search commands and check their permissions and availability."><CommandDirectory /></GuildSection>}
        {active.id === 'server-setup' && <GuildSection primary id="server-setup" title="Server setup"
          description="Create categories, channels and roles from a template. Preview every name, check permissions and limits, then confirm.">
          {!preview && <ServerSetupWizard key={selectedGuild.id} guildId={selectedGuild.id} />}
        </GuildSection>}
        {active.id === 'verification' && <GuildSection primary id="verification" title="Verification"
          description="Publish a rules acceptance panel that grants a member role through Discord.">
          <ButtonRoleEditor key={selectedGuild.id} guildId={selectedGuild.id} kind="verification" />
        </GuildSection>}
        {active.id === 'button-roles' && <GuildSection primary id="button-roles" title="Button roles" description="Publish a panel so members can opt into an ordinary Discord role.">
          <ButtonRoleEditor key={selectedGuild.id} guildId={selectedGuild.id} />
        </GuildSection>}
        {active.id === 'member-actions' && <GuildSection primary id="member-actions" title="Moderate a member"
          description="Apply a kick, ban, or timeout through Discord. Prism checks both roles and permissions before submitting the action.">
          <ModerationActions guildId={selectedGuild.id} />
        </GuildSection>}
        {active.id === 'cases' && <GuildSection primary id="cases" title="Moderation cases"
          description="Warnings, timeouts, kicks, and bans with the reason, moderator, and time. Actions from Member actions are recorded here automatically.">
          {!preview && <CasesPanel key={selectedGuild.id} guildId={selectedGuild.id} />}
        </GuildSection>}
        {(active.id === 'server-logs' || active.id === 'join-roles' || active.id === 'immunity' || active.id === 'raid') && <GuildSection primary id={active.id} title={L(active.label)}
          description={{
            'server-logs': 'Post message, member, role, and channel events to a channel you choose.',
            'join-roles': 'Refract gives new members one or more roles when they join, immediately or after a delay.',
            immunity: 'Choose roles that moderation actions, raid protection, and Prism AutoMod rules never act on.',
            raid: 'Score each join for risk, act on high-risk joins, and pause invites in an emergency.',
          }[active.id]}>
          {!preview && <SafetyEditor key={selectedGuild.id + ':' + active.id} guildId={selectedGuild.id} view={active.id} />}
        </GuildSection>}
        {active.id === 'anti-spam' && <GuildSection primary id="anti-spam" title="Anti-spam" description="Manage the Discord AutoMod rules that block spam, excessive mentions and scam links before messages appear.">
          <AutoModEditor key={selectedGuild.id} guildId={selectedGuild.id} />
          <Link className="button" href="/docs/anti-spam">Read the AutoMod setup guide</Link>
        </GuildSection>}
        {isGreetingKind(active.id) && <GuildSection primary id={active.id} title={L(active.label)}
          description={active.id === 'boost' ? t('โพสต์ข้อความขอบคุณเมื่อมีคนบูสต์เซิร์ฟเวอร์ ตกแต่งเป็น embed พร้อมรูปได้', 'Post a thank-you when someone boosts the server, as a decorated embed with an image.') :
            active.id === 'welcome-dm' ? 'Send a private welcome message when a new member joins.' :
            active.id === 'welcome' ? 'Choose how Prism welcomes new members in Discord.' : 'Choose what Prism posts when a member leaves.'}>
          <GreetingEditor key={selectedGuild.id + ':' + active.id} guildId={selectedGuild.id} guildName={selectedGuild.name} kind={active.id} />
          <Link className="button" href="/docs/welcome-goodbye">Read the setup guide</Link>
        </GuildSection>}
        {active.id === 'embeds' && embedSection}
        {active.id === 'notifications' && notificationSection}
        {active.id === 'club' && <ClubComparison locale={locale} />}
        {active.id === 'invite-tracking' && <GuildSection primary id={active.id} title={L(active.label)}
          description="Review active invite links and recorded member joins.">
          <nav className="flex flex-wrap gap-2" aria-label="Invite reports">
            <Link className="button min-h-11" aria-current={tab === 'links' ? 'page' : undefined} href={serverPath + '?view=invite-tracking&tab=links'}>Link usage</Link>
            <Link className="button min-h-11" aria-current={tab !== 'links' ? 'page' : undefined} href={serverPath + '?view=invite-tracking'}>Join history</Link>
          </nav>
          {!preview && (tab === 'links' ? <InviteInsightsPanel key={selectedGuild.id} guildId={selectedGuild.id} />
            : <InviteTrackingPanel key={selectedGuild.id} guildId={selectedGuild.id} />)}
        </GuildSection>}
        {active.id === 'reaction-roles' && <GuildSection primary id={active.id} title={L(active.label)}
          description="Offer reaction roles on a message or let Prism add reactions automatically in chosen channels.">
          {!preview && <ReactionsPanel key={selectedGuild.id} guildId={selectedGuild.id} />}
        </GuildSection>}
        {active.id === 'discord-faq' && <GuildSection primary id={active.id} title={L(active.label)}
          description="Publish common questions and answers to a Discord channel.">
          {!preview && <FaqPanel key={selectedGuild.id} guildId={selectedGuild.id} />}
        </GuildSection>}
        {active.id === 'shop-status' && <GuildSection primary id={active.id} title={L(active.label)}
          description="Rename a Discord channel automatically at weekly opening and closing times.">
          {!preview && <ShopStatusPanel key={selectedGuild.id} guildId={selectedGuild.id} />}
        </GuildSection>}
        {active.id === 'discord-counters' && <GuildSection primary id={active.id} title={L(active.label)}
          description="Display live server counts in Discord channel names.">
          {!preview && <DiscordCountersPanel key={selectedGuild.id} guildId={selectedGuild.id} />}
        </GuildSection>}
        {active.id === 'spectrum-goals' && <GuildSection primary id={active.id} title={L(active.label)}
          description={L('Colour roles from each member’s activity mix, and goals the whole server works toward together.')}>
          {!preview && <SpectrumGoalsPanel key={selectedGuild.id} guildId={selectedGuild.id} />}
        </GuildSection>}
        {active.id === 'honeypot' && <GuildSection primary id={active.id} title={L(active.label)}
          description="Send private staff alerts when someone posts in a designated decoy channel.">
          {!preview && <HoneypotPanel key={selectedGuild.id} guildId={selectedGuild.id} />}
        </GuildSection>}
        {active.id === 'suggestions' && <GuildSection primary id={active.id} title={L(active.label)}
          description="Collect member suggestions and custom forms in Discord and review submissions here.">
          {!preview && <SuggestionsPanel key={selectedGuild.id} guildId={selectedGuild.id} />}
          {!preview && <section className="grid min-w-0 gap-4 border-t border-white/10 pt-6" aria-labelledby="forms-heading">
            <div><h3 id="forms-heading" className="text-lg font-semibold">Forms</h3>
              <p className="muted text-sm">Applications, reports or requests with up to five questions. Staff approve or deny in Discord.</p></div>
            <FormsPanel key={selectedGuild.id} guildId={selectedGuild.id} />
          </section>}
        </GuildSection>}
        {active.id === 'ticket-insights' && <GuildSection primary id={active.id} title={L(active.label)}
          description="Review ticket volume, the current queue and how long tickets take to close.">
          {!preview && <TicketInsightsPanel key={selectedGuild.id} guildId={selectedGuild.id} />}
          <Link className="button min-h-11 w-fit" href="/docs/tickets">Read the ticket reporting guide</Link>
        </GuildSection>}
        {(active.id === 'tickets' || active.id === 'ticket-panels' || active.id === 'ticket-history') && (
          <GuildSection primary id={active.id} title={L(active.label)}
            description={{
              tickets: t('เลือกหมวด ยศทีมงาน และการเก็บบทสนทนา', 'Choose a category, a staff role and how transcripts are kept.'),
              'ticket-panels': t('เผยแพร่ปุ่มเปิดทิกเก็ตในห้อง Discord', 'Publish the button members use to open a ticket in Discord.'),
              'ticket-history': t('ดูทิกเก็ตที่เปิดหรือปิดแล้ว และอ่านบทสนทนาที่บันทึกไว้', 'Review open and closed tickets and read saved transcripts.'),
            }[active.id]}>
            {!preview && <TicketsPanel key={`${selectedGuild.id}:${active.id}:${closedTickets}`} guildId={selectedGuild.id} locale={locale}
              initialStatus={closedTickets ? 'closed' : 'active'} view={active.id === 'tickets' ? 'settings' : active.id === 'ticket-panels' ? 'panels' : 'history'} />}
          </GuildSection>
        )}
        {active.id === 'levels' && <GuildSection primary id="levels" title="Light · Levels"
          description="Members earn Light (XP) for chatting and eligible voice activity, level up, and receive reward roles.">
          {!preview && <LevelsPanel key={selectedGuild.id} guildId={selectedGuild.id} />}
        </GuildSection>}
        {(active.id === 'events' || active.id === 'polls' || active.id === 'giveaways') && <GuildSection primary id={active.id} title={L(active.label)}
          description={{
            events: 'Create Discord scheduled events and see who is interested.',
            polls: 'Post a native Discord poll. Each member votes once.',
            giveaways: 'Run a giveaway with one entry per member and a single fair draw.',
          }[active.id]}>
          {!preview && <CommunityPanel key={selectedGuild.id + ':' + active.id} guildId={selectedGuild.id} view={active.id} />}
        </GuildSection>}
        {(active.id === 'custom-commands' || active.id === 'autoresponders') && <GuildSection primary id={active.id} title={L(active.label)}
          description={active.id === 'custom-commands' ? 'Add server slash commands that reply with your text and can give a role.'
            : 'Reply to messages that match a trigger, or give a role.'}>
          {!preview && <AutomationPanel key={selectedGuild.id + ':' + active.id} guildId={selectedGuild.id} view={active.id} />}
        </GuildSection>}
        {active.id === 'shards' && <GuildSection primary id="shards" title="Shards"
          description="Members earn Shards with /daily and /work and can bet them in two small games. Every change is recorded.">
          {!preview && <ShardsPanel key={selectedGuild.id} guildId={selectedGuild.id} />}
          <Link className="button min-h-11 w-fit" href="/cards">Open card collection</Link>
        </GuildSection>}
        {active.id === 'profiles' && <GuildSection primary id="profiles" title="Profiles & Facets"
          description="Members show a profile with /profile. Facets are badges you award or that unlock at a Light level.">
          {!preview && <ProfilesPanel key={selectedGuild.id} guildId={selectedGuild.id} />}
        </GuildSection>}
        {active.id === 'chambers' && <GuildSection primary id="chambers" title="Chambers"
          description={t('เมื่อสมาชิกเข้าห้องเสียงหลัก Prism จะสร้างห้องชั่วคราวให้ และลบเมื่อทุกคนออก', 'When a member joins the voice lobby, Prism creates a temporary room and removes it when everyone leaves.')}>
          {!preview && <ChambersPanel key={selectedGuild.id} guildId={selectedGuild.id} />}
        </GuildSection>}
        {active.id === 'partners' && <GuildSection primary id={active.id} title={L(active.label)}
          description={t('ทีมงานพิมพ์ /partner เพื่อบันทึกพาร์ทเนอร์ Prism โพสต์ข้อความขอบคุณพร้อมยอดสัปดาห์นี้และยอดรวมของแต่ละคน', 'Staff type /partner to log a partnership. Prism posts a thank-you with each staff member’s weekly and total count.')}>
          {!preview && <PartnersPanel key={selectedGuild.id} guildId={selectedGuild.id} />}
        </GuildSection>}
        {active.id === 'birthdays' && <GuildSection primary id={active.id} title={L(active.label)}
          description={t('สมาชิกบันทึกวันเกิดด้วย /birthday แล้ว Prism อวยพรตอนเที่ยงคืน และทีมงานให้ยศที่หมดอายุเองด้วย /temprole', 'Members save birthdays with /birthday and Prism greets them at midnight; staff give roles that end by themselves with /temprole.')}>
          {!preview && <BirthdaysPanel key={selectedGuild.id} guildId={selectedGuild.id} />}
        </GuildSection>}
        {active.id === 'voice-roulette' && <GuildSection primary id={active.id} title={L(active.label)}
          description={t('โพสต์แผงปุ่มสุ่มลงห้องเสียง: สุ่มห้อง ห้องที่มีคน ห้องว่าง และออกจากห้อง', 'Post buttons that move members to a random voice channel, one with people, an empty one, or out of voice.')}>
          {!preview && <VoiceRoulettePanelEditor key={selectedGuild.id} guildId={selectedGuild.id} />}
        </GuildSection>}
        {active.id === 'auto-reacts' && <GuildSection primary id={active.id} title={L(active.label)}
          description={t('ให้ Prism ใส่อีโมจิกับข้อความใหม่ในห้องที่เลือก', 'Let Prism react to new messages in selected channels.')}>
          {!preview && <AutoReactsPanel key={selectedGuild.id} guildId={selectedGuild.id} />}
        </GuildSection>}
        {(active.id === 'starboard' || active.id === 'scheduled' || active.id === 'auto-delete') && <GuildSection primary id={active.id} title={L(active.label)}
          description={{
            starboard: 'Copy messages that reach enough reactions to a starboard channel.',
            scheduled: 'Post a message later or on a repeat, and let members set reminders with /remind. Prism sends what is due every few minutes.',
            'auto-delete': 'Delete messages after a set time in chosen channels, and set slowmode. Auto delete runs every few minutes.',
          }[active.id]}>
          {!preview && <ServerToolsPanel key={selectedGuild.id + ':' + active.id} guildId={selectedGuild.id} view={active.id} />}
        </GuildSection>}
        {active.id === 'staff' && <GuildSection primary id="staff" title="Staff & managers"
          description="Give roles access to chosen dashboard modules without Manage Server. Discord permissions are still checked for every action.">
          {!preview && <StaffPanel key={selectedGuild.id} guildId={selectedGuild.id} />}
          {!preview && <div className="mt-8"><BackupPanel key={selectedGuild.id} guildId={selectedGuild.id} /></div>}
        </GuildSection>}
        {active.id === 'anti-nuke' && <GuildSection primary id="anti-nuke" title="Anti-nuke"
          description="Watch the Discord audit log for many destructive changes by one account in a short time, alert your team, and optionally remove that account’s dangerous roles.">
          {!preview && <AntiNukePanel key={selectedGuild.id} guildId={selectedGuild.id} />}
        </GuildSection>}
        {active.id === 'bot-profile' && <GuildSection primary id={active.id} title={L(active.label)}
          description={t('การเปลี่ยนแปลงมีผลเฉพาะเซิร์ฟเวอร์นี้', 'Changes apply to this server.')}>
          {!preview && <BotProfileEditor key={selectedGuild.id} guildId={selectedGuild.id} locale={locale} />}
        </GuildSection>}
        {active.id === 'sticky-messages' && <GuildSection primary id={active.id} title={L(active.label)}
          description="Keep an important message near the bottom of an active Discord channel.">
          {!preview && <StickyEditor key={selectedGuild.id} guildId={selectedGuild.id} />}
        </GuildSection>}
        {active.id === 'music-player' && <GuildSection primary id={active.id} title={L(active.label)}
          description={t('ดูเพลงที่กำลังเล่น จัดคิว และเปิดเพลย์ลิสต์ในห้องเสียง', 'Check what is playing, manage the queue and play saved playlists in voice.')}>
          {!preview && <MusicControlsPanel key={selectedGuild.id} guildId={selectedGuild.id} settingsHref={viewLink('music')} />}
        </GuildSection>}
        {active.id === 'music' && (
          settings ? <GuildSection primary id={active.id} title={L(active.label)}
            description={t('เปิดหรือปิดเพลงและตั้งค่ายศที่ควบคุมเพลงได้', 'Turn music on or off and choose who can control playback.')}>
            <GuildSettings key={selectedGuild.id + ':music'} guildId={selectedGuild.id} settings={settings} feature="music" preview={preview} />
            <Link className="button" href="/docs/music">Read the setup guide</Link>
          </GuildSection> : <DashboardNotice title={L(active.label)}><p>Prism hasn’t loaded settings for this server yet.</p>
            <Link href="/docs/music" className="mt-3 inline-block text-indigo-200 underline">Check setup and availability</Link>
          </DashboardNotice>
        )}
      </main>
      </div>
    </div>
  )
}

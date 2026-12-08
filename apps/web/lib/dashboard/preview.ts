import 'server-only'
import { defaultLocale, localize, type Locale, type Localized } from '@/lib/i18n'
import type { DashboardData, DashboardDay, DashboardGuild, DashboardStats } from '@/types/dashboard'

const demoGuilds: { id: string; name: Localized }[] = [
  { id: '1100000000000000001', name: { th: 'Prism กรุงเทพ', en: 'Prism Bangkok' } },
  { id: '1100000000000000002', name: { th: 'ชมรมเกมกลางคืน', en: 'Midnight Gaming Club' } },
  { id: '1100000000000000003', name: { th: 'ห้องทดลองแสงปริซึม', en: 'Prism Light Lab' } },
]

function previewStats(guild: DashboardGuild, locale: Locale): DashboardStats {
  const index = demoGuilds.findIndex(candidate => candidate.id === guild.id)
  const credits = [120, 145, 130, 225, 185, 254, 216]
  const games = [36, 48, 41, 78, 65, 89, 76]
  const tracks = [62, 70, 57, 104, 85, 121, 107]
  const tickets = [5, 7, 4, 12, 8, 11, 9]
  const dateParts = new Intl.DateTimeFormat('en', { timeZone: 'Asia/Bangkok', year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts()
  const dateValue = (type: 'year' | 'month' | 'day') => Number(dateParts.find(part => part.type === type)?.value)
  const today = Date.UTC(dateValue('year'), dateValue('month') - 1, dateValue('day'))
  const lastEvening = today - 7 * 60 * 60_000 - 5 * 60 * 60_000
  const activityLast7Days: DashboardDay[] = credits.map((count, day) => ({
    date: new Date(today - (6 - day) * 86_400_000).toISOString().slice(0, 10),
    credits: Math.round(count / (index + 1)),
    games: Math.round(games[day]! / (index + 1)),
    tracks: Math.round(tracks[day]! / (index + 1)),
    tickets: Math.round(tickets[day]! / (index + 1)),
  }))

  return {
    wallets: String(Math.round(1284 / (index + 1))),
    credits: String(Math.round(842560 / (index + 1))),
    membersWithXp: String(Math.round(846 / (index + 1))),
    openTickets: String(8 - index * 2),
    ownedCards: String(Math.round(3206 / (index + 1))),
    activeAlerts: String(6 - index),
    transactionsLast7Days: activityLast7Days.map(day => String(day.credits)),
    activityLast7Days,
    activity: [
      { id: '1', eventType: 'ticket.opened', label: localize(locale, 'เปิดทิกเก็ตใหม่ในแผนกช่วยเหลือ', 'Opened a new support ticket'), createdAt: new Date(lastEvening - 12 * 60_000).toISOString() },
      { id: '2', eventType: 'level.reward', label: localize(locale, 'มอบยศนักสำรวจให้สมาชิกเลเวล 10', 'Awarded Explorer role for reaching level 10'), createdAt: new Date(lastEvening - 47 * 60_000).toISOString() },
      { id: '3', eventType: 'social.delivered', label: localize(locale, 'ส่งการแจ้งเตือนไลฟ์ Twitch', 'Sent a Twitch livestream notification'), createdAt: new Date(lastEvening - 79 * 60_000).toISOString() },
      { id: '4', eventType: 'card.obtained', label: localize(locale, 'ได้รับการ์ดระดับตำนานจากกาชา', 'Pulled a Legendary card in gacha'), createdAt: new Date(lastEvening - 130 * 60_000).toISOString() },
    ],
  }
}

export function previewDashboard(guildId: string | undefined, inviteUrl: string | null, locale: Locale = defaultLocale): DashboardData {
  // The last demo server has no Prism yet, so the chooser shows both groups (manage / invite first).
  const guilds = demoGuilds.map(({ id, name }, index) => ({ id, name: name[locale], iconUrl: null, botPresence: index === demoGuilds.length - 1 ? 'not-installed' as const : 'installed' as const }))
  const selectedGuild = guilds.find(guild => guild.id === guildId) ?? null
  return {
    mode: 'preview', status: guildId && !selectedGuild ? 'forbidden' : 'ready',
    viewer: { id: '1100000000000000101', name: localize(locale, 'ปริซึมเดโม', 'Prism Demo'), avatarUrl: null },
    guilds, selectedGuild, loginUrl: null, inviteUrl, error: null,
    settings: selectedGuild ? { locale: 'en', prefix: '!', xpEnabled: true, levelNotifications: true, ticketEnabled: true,
      musicEnabled: true, moderationLogChannelId: null } : null,
    stats: selectedGuild ? previewStats(selectedGuild, locale) : null,
  }
}

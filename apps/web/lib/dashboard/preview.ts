import 'server-only'
import type { DashboardData, DashboardDay, DashboardGuild, DashboardStats } from '@/types/dashboard'

const guilds: DashboardGuild[] = [
  { id: '1100000000000000001', name: 'Prism กรุงเทพ', iconUrl: null },
  { id: '1100000000000000002', name: 'ชมรมเกมกลางคืน', iconUrl: null },
  { id: '1100000000000000003', name: 'ห้องทดลองแสงปริซึม', iconUrl: null },
]

function previewStats(guild: DashboardGuild): DashboardStats {
  const index = guilds.indexOf(guild)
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
      { id: '1', eventType: 'ticket.opened', label: 'เปิดทิกเก็ตใหม่ในแผนกช่วยเหลือ', createdAt: new Date(lastEvening - 12 * 60_000).toISOString() },
      { id: '2', eventType: 'level.reward', label: 'มอบยศนักสำรวจให้สมาชิกเลเวล 10', createdAt: new Date(lastEvening - 47 * 60_000).toISOString() },
      { id: '3', eventType: 'social.delivered', label: 'ส่งการแจ้งเตือนไลฟ์ Twitch', createdAt: new Date(lastEvening - 79 * 60_000).toISOString() },
      { id: '4', eventType: 'card.obtained', label: 'ได้รับการ์ดระดับตำนานจากกาชา', createdAt: new Date(lastEvening - 130 * 60_000).toISOString() },
    ],
  }
}

export function previewDashboard(guildId: string | undefined, inviteUrl: string | null): DashboardData {
  const selectedGuild = guilds.find(guild => guild.id === guildId) ?? null
  return {
    mode: 'preview', status: guildId && !selectedGuild ? 'forbidden' : 'ready',
    viewer: { id: '1100000000000000101', name: 'ปริซึมเดโม', avatarUrl: null },
    guilds, selectedGuild, loginUrl: null, inviteUrl, error: null,
    settings: selectedGuild ? { locale: 'th', prefix: '!', xpEnabled: true, levelNotifications: true, ticketEnabled: true,
      musicEnabled: true, djRoleId: null, moderationLogChannelId: null } : null,
    stats: selectedGuild ? previewStats(selectedGuild) : null,
  }
}

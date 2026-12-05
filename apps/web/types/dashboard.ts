export interface DashboardIdentity {
  id: string
  name: string
  avatarUrl: string | null
}

export interface DashboardGuild {
  id: string
  name: string
  iconUrl: string | null
  // Set when the viewer opens this server through a Prism Manager role instead of Manage Server.
  manager?: boolean
  botPresence?: 'installed' | 'not-installed'
}

export interface DashboardSettings {
  locale: 'th' | 'en'
  prefix: string
  xpEnabled: boolean
  levelNotifications: boolean
  ticketEnabled: boolean
  musicEnabled: boolean
  djRoleId: string | null
  moderationLogChannelId: string | null
}

export interface DashboardActivity {
  id: string
  eventType: string
  createdAt: string
  label?: string
}

export interface DashboardDay {
  date: string
  credits: number
  games: number
  tracks: number | null
  tickets: number
}

export interface DashboardStats {
  wallets: string
  credits: string
  membersWithXp: string
  openTickets: string
  ownedCards: string
  activeAlerts: string
  transactionsLast7Days: string[]
  activityLast7Days: DashboardDay[]
  activity: DashboardActivity[]
}

export interface DashboardData {
  mode: 'preview' | 'live'
  status: 'ready' | 'signed-out' | 'empty' | 'error' | 'forbidden'
  viewer: DashboardIdentity | null
  guilds: DashboardGuild[]
  selectedGuild: DashboardGuild | null
  settings: DashboardSettings | null
  stats: DashboardStats | null
  loginUrl: string | null
  inviteUrl: string | null
  error: string | null
  /** Why status is 'error': drives the retry button. retryAfter is in seconds when Discord said how long to wait. */
  errorKind?: 'rate-limited' | 'discord-unavailable' | 'database' | 'unknown'
  retryAfter?: number | null
  // Modules a Manager may open in the selected server; null for admins (everything).
  managerModules?: string[] | null
}

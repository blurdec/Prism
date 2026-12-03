import 'server-only'
import { cookies } from 'next/headers'
import { defaultLocale, localize, type Locale } from '@/lib/i18n'
import type { DashboardData } from '@/types/dashboard'
import { dashboardConfig, discordBotInviteUrl, discordOAuthConfig, DISCORD_AUTH_PATH } from './config'
import { readGuildDashboard } from './database'
import { DiscordRequestError, readDiscordIdentity } from './discord'
import { cookieName, readSession } from './session'

export type { DashboardData } from '@/types/dashboard'

export async function getDashboard(guildId?: string, locale: Locale = defaultLocale, needsDatabase = true): Promise<DashboardData> {
  const auth = discordOAuthConfig()
  const inviteUrl = discordBotInviteUrl()

  const data: DashboardData = {
    mode: 'live', status: 'signed-out', loginUrl: DISCORD_AUTH_PATH, inviteUrl,
    viewer: null, guilds: [], selectedGuild: null, settings: null, stats: null, error: null,
  }
  if (!auth) return { ...data, status: 'error', loginUrl: null, error: 'Discord sign-in is currently unavailable.' }
  const session = readSession(auth, (await cookies()).get(cookieName(auth, 'session'))?.value)
  if (!session) return data

  try {
    const { viewer, guilds } = await readDiscordIdentity(session.accessToken)
    data.viewer = viewer
    data.guilds = guilds
    data.selectedGuild = guilds.find(guild => guild.id === guildId) ?? null
  } catch (error) {
    if (error instanceof DiscordRequestError && error.status === 401) return data
    return { ...data, status: 'error', error: localize(locale, 'ตรวจสอบสิทธิ์กับ Discord ไม่สำเร็จ โปรดลองอีกครั้ง', 'We couldn’t verify your Discord permissions. Try again.') }
  }

  if (guildId === undefined) return { ...data, status: data.guilds.length > 0 ? 'ready' : 'empty' }
  if (!data.selectedGuild) return { ...data, status: 'forbidden' }
  if (!needsDatabase) return { ...data, status: 'ready' }
  const config = dashboardConfig(auth)
  if (!config) return { ...data, status: 'empty' }

  try {
    const live = await readGuildDashboard(config, data.selectedGuild.id)
    return live ? { ...data, ...live, status: 'ready' } : { ...data, status: 'empty' }
  } catch {
    return { ...data, status: 'error', error: localize(locale, 'โหลดข้อมูลเซิร์ฟเวอร์จากฐานข้อมูลไม่สำเร็จ โปรดลองอีกครั้ง', 'We couldn’t load server data from the database. Try again.') }
  }
}

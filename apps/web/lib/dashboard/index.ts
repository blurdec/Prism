import 'server-only'
import { cookies } from 'next/headers'
import type { DashboardData } from '@/types/dashboard'
import { dashboardConfig, discordBotInviteUrl, DISCORD_AUTH_PATH } from './config'
import { readGuildDashboard } from './database'
import { DiscordRequestError, readDiscordIdentity } from './discord'
import { previewDashboard } from './preview'
import { cookieName, readSession } from './session'

export type { DashboardData } from '@/types/dashboard'

export async function getDashboard(guildId?: string): Promise<DashboardData> {
  const config = dashboardConfig()
  const inviteUrl = discordBotInviteUrl()
  if (!config) return previewDashboard(guildId, inviteUrl)

  const data: DashboardData = {
    mode: 'live', status: 'signed-out', loginUrl: new URL(DISCORD_AUTH_PATH, config.origin).toString(), inviteUrl,
    viewer: null, guilds: [], selectedGuild: null, settings: null, stats: null, error: null,
  }
  const session = readSession(config, (await cookies()).get(cookieName(config, 'session'))?.value)
  if (!session) return data

  try {
    const { viewer, guilds } = await readDiscordIdentity(session.accessToken)
    data.viewer = viewer
    data.guilds = guilds
    data.selectedGuild = guilds.find(guild => guild.id === guildId) ?? null
  } catch (error) {
    if (error instanceof DiscordRequestError && error.status === 401) return data
    return { ...data, status: 'error', error: 'ตรวจสอบสิทธิ์กับ Discord ไม่สำเร็จ โปรดลองอีกครั้ง' }
  }

  if (guildId === undefined) return { ...data, status: data.guilds.length > 0 ? 'ready' : 'empty' }
  if (!data.selectedGuild) return { ...data, status: 'forbidden' }

  try {
    const live = await readGuildDashboard(config, data.selectedGuild.id)
    return live ? { ...data, ...live, status: 'ready' } : { ...data, status: 'empty' }
  } catch {
    return { ...data, status: 'error', error: 'โหลดข้อมูลเซิร์ฟเวอร์จากฐานข้อมูลไม่สำเร็จ โปรดลองอีกครั้ง' }
  }
}

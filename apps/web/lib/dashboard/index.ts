import 'server-only'
import { cookies } from 'next/headers'
import { defaultLocale, localize, type Locale } from '@/lib/i18n'
import type { DashboardData } from '@/types/dashboard'
import { dashboardConfig, discordBotInviteUrl, discordOAuthConfig, DISCORD_AUTH_PATH } from './config'
import { readGuildDashboard } from './database'
import { readSettings } from './settings'
import { discordFailure, readDiscordIdentity } from './discord'
import { cookieName, readSession } from './session'
import { prioritizeInstalledGuilds } from './guild-presence'
import { managerGuildIds, readManagerAccess } from '@/lib/community/staff'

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
    const { viewer, guilds, memberGuilds } = await readDiscordIdentity(session.accessToken)
    data.viewer = viewer
    data.guilds = guilds
    data.selectedGuild = guilds.find(guild => guild.id === guildId) ?? null
    data.managerModules = null
    // Wave 3: servers opened through a Prism Manager role. Roles are checked through the bot.
    const config = dashboardConfig(auth)
    const botToken = process.env.DISCORD_BOT_TOKEN?.trim()
    const bot = botToken ? { discordBotId: auth.clientId, discordBotToken: botToken } : null
    if (config && bot) {
      const others = memberGuilds.filter(guild => !guilds.some(item => item.id === guild.id))
      if (guildId !== undefined && !data.selectedGuild) {
        const member = others.find(guild => guild.id === guildId)
        const modules = member ? await readManagerAccess(config, bot, member.id, viewer.id).catch((): string[] => []) : []
        if (member && modules.length) { data.selectedGuild = { ...member, manager: true }; data.managerModules = modules }
      } else if (guildId === undefined) {
        const ids = await managerGuildIds(config, bot, others.map(guild => guild.id), viewer.id).catch((): string[] => [])
        data.guilds = [...guilds, ...others.filter(guild => ids.includes(guild.id)).map(guild => ({ ...guild, manager: true }))]
      }
    }
    if (guildId === undefined && bot) data.guilds = await prioritizeInstalledGuilds(bot, data.guilds)
  } catch (error) {
    const failure = discordFailure(error)
    if (failure?.kind === 'session') return data
    if (failure?.kind === 'rate-limited') {
      const wait = failure.retryAfter
      return { ...data, status: 'error', errorKind: 'rate-limited', retryAfter: wait, error: wait
        ? localize(locale, `Discord จำกัดความถี่คำขอชั่วคราว รอ ${wait} วินาทีแล้วลองใหม่`, `Discord is limiting requests right now. Wait ${wait} seconds, then try again.`)
        : localize(locale, 'Discord จำกัดความถี่คำขอชั่วคราว รอสักครู่แล้วลองใหม่', 'Discord is limiting requests right now. Wait a moment, then try again.') }
    }
    if (failure?.kind === 'unavailable') return { ...data, status: 'error', errorKind: 'discord-unavailable',
      error: localize(locale, 'Discord ไม่ตอบสนองชั่วคราว ตรวจสอบสิทธิ์ไม่ได้ในตอนนี้ โปรดลองใหม่อีกครั้ง', 'Discord isn’t responding right now, so we couldn’t check your permissions. Try again shortly.') }
    return { ...data, status: 'error', errorKind: 'unknown', error: localize(locale, 'ตรวจสอบสิทธิ์กับ Discord ไม่สำเร็จ โปรดลองอีกครั้ง', 'We couldn’t verify your Discord permissions. Try again.') }
  }

  if (guildId === undefined) return { ...data, status: data.guilds.length > 0 ? 'ready' : 'empty' }
  if (!data.selectedGuild) return { ...data, status: 'forbidden' }
  if (!needsDatabase || data.managerModules) return { ...data, status: 'ready' }
  const config = dashboardConfig(auth)
  if (!config) return { ...data, status: 'empty' }

  try {
    const live = await readGuildDashboard(config, data.selectedGuild.id)
    // A server nobody has saved yet starts from the defaults, so Save can create its row.
    return live ? { ...data, ...live, status: 'ready' } : { ...data, settings: readSettings(null), status: 'ready' }
  } catch {
    return { ...data, status: 'error', errorKind: 'database', error: localize(locale, 'โหลดข้อมูลเซิร์ฟเวอร์จากฐานข้อมูลไม่สำเร็จ โปรดลองอีกครั้ง', 'We couldn’t load server data from the database. Try again.') }
  }
}

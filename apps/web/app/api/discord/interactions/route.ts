import { changeButtonRole, changeMenuRoles } from '@/lib/discord/button-roles'
import { isSnowflake } from '@/types/discord'
import { after } from 'next/server'
import { dashboardConfig } from '@/lib/dashboard/config'
import { discordFetch } from '@/lib/notifications/discord'
import { isStaff, handleCommand, handleGiveawayButton, handleTicketButton, handleTicketCommand, handleTicketRating, readInteractionContext, type Runtime } from '@/lib/community/runtime'
import { isTicketRating } from '@/lib/community/tickets'
import { blackjackButton, chamberPanelAction, deferredToolCommands, handleToolCommand, handleTradeButton, startBlackjack } from '@/lib/community/tools-runtime'
import { blackjackPrefix } from '@/lib/community/blackjack'
import { handleActivitySlash } from '@/lib/community/activity-slash-server'
import { commandInput } from '@/lib/community/tools'
import { readCommunitySettings } from '@/lib/community/database'
import { tradePrefix } from '@/lib/cards/discord'
import { finishForm, openForm } from '@/lib/community/forms-server'
import { isModerationCommand, moderationCommandNames } from '@/lib/safety/mod-commands'
import { handleModCommand } from '@/lib/safety/mod-commands-server'
import { musicButtonPrefix, musicRequestId, parseMusicButton, parseMusicCommand, parseMusicPanelButton, parseMusicRequestModal, parseTtsCommand } from '@/lib/music/commands'
import { handleMusicSetup } from '@/lib/discord/music-setup'
import { isRecord } from '@/lib/notifications/template'
import { handleMusic } from '@/lib/music/queue-server'
import { parseVoiceRouletteButton, voiceRoulettePrefix } from '@/lib/discord/voice-roulette'
import { parseChamberAction } from '@/lib/community/chamber-panel'
import { parsePartnerInput, partnerEmbed } from '@/lib/community/partners'
import { recordPartner } from '@/lib/community/partners-server'
import { handleBirthdayCommand, handleTimedRoleCommand } from '@/lib/community/birthdays-server'
import { parseFocusCommand, spectrumTarget } from '@/lib/community/activity-commands'
import { focusStatsEmbed, goalEmbed, spectrumEmbed, statsEmbed } from '@/lib/community/activity'
import { readFocusStats, readMemberStats, readSpectrumTotals } from '@/lib/community/activity-server'
import { goalViews } from '@/lib/community/goals-server'
import { ticketReply } from '@/lib/community/tickets'
import { toolReply } from '@/lib/community/tool-replies'
import { finishSuggestion, openSuggestion } from '@/lib/community/suggestions-discord'
import { handleInteraction } from '../../../../lib/discord/handler'
import { editOriginal } from '../../../../lib/discord/follow-up'
import { buildHelp, keepCommandsCurrent } from '@/lib/discord/help-server'
import { serverInfoEmbed } from '@/lib/discord/utility-commands'

export const runtime = 'nodejs'
export const maxDuration = 60

export async function POST(request: Request) {
  const discordBotId = process.env.DISCORD_APPLICATION_ID
  const discordBotToken = process.env.DISCORD_BOT_TOKEN?.trim()
  const secret = process.env.DASHBOARD_SESSION_SECRET
  const config = isSnowflake(discordBotId) && discordBotToken ? { discordBotId, discordBotToken } : null
  const dashboard = dashboardConfig()
  const community: Runtime | null = config && dashboard
    ? { config: dashboard, botId: config.discordBotId, origin: dashboard.origin, discord: (path, init) => discordFetch(config, path, init) }
    : null
  return handleInteraction(request, {
    publicKeyHex: process.env.DISCORD_PUBLIC_KEY,
    applicationId: process.env.DISCORD_APPLICATION_ID,
    schedule: after,
    edit: editOriginal,
    keepCommands: config ? guildId => keepCommandsCurrent(config, guildId) : undefined,
    help: config && dashboard ? (payload, view, locale) => buildHelp(config, dashboard.origin, payload, view, locale) : undefined,
    changeRole: config && secret && /^[a-f0-9]{64}$/i.test(secret) ? input => changeButtonRole(config, secret, input) : undefined,
    verificationText: dashboard ? async guildId => (await readCommunitySettings(dashboard, guildId))?.verification ?? null : undefined,
    changeMenu: config && secret && /^[a-f0-9]{64}$/i.test(secret) ? input => changeMenuRoles(config, secret, input) : undefined,
    forms: community ? {
      open: (customId, payload) => openForm(community, customId, payload),
      finish: (customId, payload) => finishForm(community, customId, payload),
    } : undefined,
    suggestions: dashboard ? {
      open: (customId, payload) => openSuggestion(dashboard, customId, payload),
      finish: (customId, payload) => finishSuggestion(dashboard, customId, payload),
    } : undefined,
    community: community ? {
      async component(customId, payload) {
        if (isTicketRating(customId)) {
          // Rating buttons arrive in the owner's DM, where Discord sends `user` instead of `member`.
          const user = isRecord(payload.user) ? payload.user : null
          return user && typeof user.id === 'string' && user.bot !== true
            ? handleTicketRating(community, customId, user.id) : 'This rating button is no longer available.'
        }
        const context = readInteractionContext(payload)
        if (!context) return 'This button works only inside a server.'
        if (customId === musicRequestId) {
          return handleMusic(community.config, payload, context.guildId, context.member.userId, context.member.bot ? null : parseMusicRequestModal(payload.data))
        }
        const chamberAction = parseChamberAction(customId)
        if (chamberAction) {
          if (context.member.bot) return 'Bots cannot use this panel.'
          const settings = await readCommunitySettings(community.config, context.guildId).catch(() => null)
          if (!settings) return 'Prism could not load this server’s settings. Try again shortly.'
          return chamberPanelAction(community, context, chamberAction, payload.data, settings)
        }
        // Random voice room panel: works whether or not the music module is on, but needs the Music Worker.
        if (customId.startsWith(voiceRoulettePrefix)) {
          return handleMusic(community.config, payload, context.guildId, context.member.userId,
            context.member.bot ? null : parseVoiceRouletteButton(customId), undefined, async () => true)
        }
        if (customId.startsWith(musicButtonPrefix)) {
          const message = payload.message
          const scoped = context.messageId && isRecord(message) && isRecord(message.author) && message.author.id === community.botId
            ? parseMusicPanelButton(customId, context.channelId, context.messageId) : null
          return handleMusic(community.config, payload, context.guildId, context.member.userId,
            context.member.bot ? null : scoped ?? parseMusicButton(customId))
        }
        if (customId.startsWith(blackjackPrefix)) {
          if (context.member.bot) return 'Bots cannot use this command.'
          return blackjackButton(community, context, customId)
        }
        if (customId.startsWith(tradePrefix)) {
          if (context.member.bot) return 'Bots cannot trade cards.'
          const settings = await readCommunitySettings(community.config, context.guildId).catch(() => null)
          return handleTradeButton(community, context, customId, settings)
        }
        return customId.startsWith('prism:ticket:') ? ticketReply(context.locale ?? 'th', await handleTicketButton(community, context, customId, isRecord(payload.data) ? payload.data.values : undefined)) : handleGiveawayButton(community, context, customId)
      },
      async command(name, payload) {
        const context = readInteractionContext(payload)
        if (!context) return null
        if (name === 'serverinfo') {
          const response = await community.discord(`/guilds/${context.guildId}?with_counts=true`).catch(() => null)
          const embed = response?.ok ? serverInfoEmbed(await response.json().catch(() => null), context.locale ?? 'th') : null
          if (!response?.ok) await response?.body?.cancel().catch(() => {})
          return embed ? { content: '', embeds: [embed], private: false }
            : { content: context.locale === 'en' ? 'Prism could not read this server from Discord. Try again shortly.' : 'Prism อ่านข้อมูลเซิร์ฟเวอร์จาก Discord ไม่ได้ ลองอีกครั้ง', private: true }
        }
        if (name === 'setup' && config) return { content: await handleMusicSetup(community, context, config), private: true }
        if (name === 'music') {
          const reply = await handleMusic(community.config, payload, context.guildId, context.member.userId, parseMusicCommand(payload.data))
          return { ...reply, private: true }
        }
        if (name === 'spectrum') {
          const target = spectrumTarget(payload.data, context.member)
          if (!target) return { content: context.locale === 'en' ? 'Bots have no spectrum.' : 'บอทไม่มีสเปกตรัม', private: true }
          const totals = await readSpectrumTotals(community.config, context.guildId, target.userId)
          return { content: '', embeds: [spectrumEmbed(target.name, totals, context.locale ?? 'th')], private: false }
        }
        if (name === 'partner') {
          const settings = await readCommunitySettings(community.config, context.guildId).catch(() => null)
          const partners = settings?.partners
          if (!partners?.enabled || !partners.channelId) return { content: 'ตัวนับพาร์ทเนอร์ยังไม่ได้เปิด ตั้งค่าได้ที่แดชบอร์ด → พาร์ทเนอร์', private: true }
          if (context.member.bot || !isStaff(context.member, partners.staffRoleId)) return { content: 'คำสั่งนี้ใช้ได้เฉพาะทีมงาน', private: true }
          const input = parsePartnerInput(payload.data)
          if (!input) return { content: 'ใส่ชื่อเซิร์ฟเวอร์พาร์ทเนอร์', private: true }
          const counts = await recordPartner(community.config, context.guildId, context.guildName, context.member.userId, input.partner, input.contactId).catch(() => null)
          if (!counts) return { content: 'Prism บันทึกพาร์ทเนอร์ไม่ได้ ลองอีกครั้ง', private: true }
          const posted = await community.discord(`/channels/${partners.channelId}/messages`, {
            method: 'POST', headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ embeds: [partnerEmbed(partners, { ...input, staffId: context.member.userId }, counts)], allowed_mentions: { parse: [] } }),
          }).catch(() => null)
          await posted?.body?.cancel().catch(() => {})
          return { content: posted?.ok
            ? `บันทึกแล้ว · สัปดาห์นี้คุณได้ ${counts.week} พาร์ทเนอร์ · ทั้งหมด ${counts.total} · โพสต์ใน <#${partners.channelId}>`
            : `บันทึกแล้ว (สัปดาห์นี้ ${counts.week} · ทั้งหมด ${counts.total}) แต่ Prism โพสต์ใน <#${partners.channelId}> ไม่ได้ ตรวจสิทธิ์ส่งข้อความและ Embed Links`, private: true }
        }
        if (name === 'birthday' || name === 'temprole') {
          const settings = await readCommunitySettings(community.config, context.guildId).catch(() => null)
          if (!settings) return { content: 'Prism โหลดการตั้งค่าของเซิร์ฟเวอร์ไม่ได้ ลองอีกครั้ง', private: true }
          const content = name === 'birthday'
            ? await handleBirthdayCommand(community, context, payload.data, settings)
            : await handleTimedRoleCommand(community, context, payload.data, settings)
          return { content, private: true }
        }
        if (name === 'stats') {
          const target = spectrumTarget(payload.data, context.member)
          if (!target) return { content: context.locale === 'en' ? 'Bots have no stats.' : 'บอทไม่มีสถิติ', private: true }
          const stats = await readMemberStats(community.config, context.guildId, target.userId)
          return { content: '', embeds: [statsEmbed(target.name, stats, context.locale ?? 'th')], private: false }
        }
        if (name === 'goal') {
          const goals = await goalViews(community.config, context.guildId)
          return goals.length
            ? { content: '', embeds: goals.map(goalEmbed), private: false }
            : { content: 'ตอนนี้ยังไม่มีเป้าหมายของเซิร์ฟเวอร์ แอดมินสร้างได้ที่แดชบอร์ด → Spectrum & goals', private: false }
        }
        if (name === 'focus') {
          const request = context.member.bot ? null : parseFocusCommand(payload.data, context.channelId)
          if (request === 'stats') return { content: '', embeds: [focusStatsEmbed(await readFocusStats(community.config, context.guildId, context.member.userId))], private: true }
          return { ...await handleMusic(community.config, payload, context.guildId, context.member.userId, request), private: true }
        }
        if (name === 'tts') {
          const reply = await handleMusic(community.config, payload, context.guildId, context.member.userId,
            context.member.bot ? null : parseTtsCommand(payload.data, context.channelId))
          return { ...reply, private: true }
        }
        if (name === 'ticket') {
          const { sub, values } = commandInput(payload.data)
          const value = sub === 'transcript' ? values.id : values.user
          return { content: ticketReply(context.locale ?? 'th', await handleTicketCommand(community, context, sub ?? '', typeof value === 'string' ? value : null)), private: true }
        }
        if (name === 'giveaway' || name === 'invites' || name === 'invite') {
          return { content: await handleActivitySlash(community, context, name, payload.data), private: true }
        }
        if (isModerationCommand(name)) return { content: await handleModCommand(community.config, config!, context, name, payload), private: true }
        if (name === 'shards' && commandInput(payload.data).sub === 'blackjack') {
          const settings = await readCommunitySettings(community.config, context.guildId).catch(() => null)
          if (!settings) return { content: 'Prism could not load this server’s settings. Try again shortly.', private: true }
          const reply = await startBlackjack(community, context, payload, settings)
          return { content: toolReply(context.locale ?? 'th', reply.content), components: reply.components, private: true }
        }
        if (deferredToolCommands.includes(name)) {
          const settings = await readCommunitySettings(community.config, context.guildId).catch(() => null)
          if (!settings) return { content: 'Prism could not load this server’s settings. Try again shortly.', private: true }
          const content = await handleToolCommand(community, context, name, payload, settings)
          return content ? { content: toolReply(context.locale ?? 'th', content), private: true } : null
        }
        return handleCommand(community, context, name)
      },
      deferred: [...deferredToolCommands, ...moderationCommandNames, 'music', 'tts', 'focus', 'setup', 'ticket', 'partner', 'birthday', 'temprole', 'giveaway', 'invite', 'invites'],
      publicDeferred: ['spectrum', 'stats', 'goal', 'serverinfo'],
    } : undefined,
  })
}

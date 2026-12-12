import 'server-only'
import type { InteractionContext, Runtime } from '@/lib/community/runtime'
import { database } from '@/lib/dashboard/database'
import { channelPermissions, permissionBits as p } from '@/lib/discord/permissions'
import { readChannelPermissionContext } from '@/lib/notifications/discord'
import { isRecord } from '@/lib/notifications/template'
import { nonceFor } from '@/lib/safety/engine'
import { has } from '@/lib/safety/request'
import { readSetupContext, type SetupContext } from '@/lib/server-setup/discord'
import { isSnowflake } from '@/types/discord'

const marker = 'Prism Music · Setup panel'
const caption = '-# ' + marker
const artwork = 'https://prism-bot-community.vercel.app/brand/'
const categoryName = 'Prism Music'
const textName = 'prism-music'
const voiceName = 'Prism Music'

async function write(rt: Runtime, path: string, payload: Record<string, unknown>, actor: string) {
  const response = await rt.discord(path, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'X-Audit-Log-Reason': encodeURIComponent('Prism music setup by Discord user ' + actor) },
    body: JSON.stringify(payload),
  })
  if (response.status === 429) {
    const retry = Number(response.headers.get('retry-after'))
    await response.body?.cancel().catch(() => {})
    throw new Error(Number.isFinite(retry) && retry > 0 ? `Discord is rate-limiting setup. Retry in ${Math.ceil(retry)} seconds.` : 'Discord is rate-limiting setup. Try again shortly.')
  }
  if (!response.ok) {
    await response.body?.cancel().catch(() => {})
    throw new Error('Discord rejected a setup action. Check Prism’s permissions and channel limits.')
  }
  const result: unknown = await response.json()
  if (!isRecord(result) || !isSnowflake(result.id)) throw new Error('Discord did not confirm the setup action. Run /setup again to recover.')
  return result.id
}

type Panel = { channelId: string; messageId: string }
type ChannelAccess = (channelId: string) => Promise<{ topic: string } | null>
type ReadSetup = () => Promise<SetupContext | null>
type Provisioned = { panel: Panel | null; content: string }

export async function provisionMusicRooms(
  rt: Runtime, ctx: InteractionContext, saved: Panel | null, readSetup: ReadSetup, canPost: ChannelAccess,
): Promise<Provisioned> {
  // Replies follow the member's language, Thai by default; the panel itself is bilingual.
  const t = (th: string, en: string) => ctx.locale === 'en' ? en : th
  const setup = await readSetup()
  if (!setup || !has(BigInt(setup.snapshot.shared), p.MANAGE_CHANNELS)) {
    return { panel: null, content: t('ทั้งคุณและ Prism ต้องมีสิทธิ์ Manage Channels เพื่อตั้งค่าห้องเพลง', 'You and Prism both need Manage Channels to set up the music rooms.') }
  }
  const { guildId, member } = ctx
  const channels = setup.snapshot.channels
  const guildChannels = `/guilds/${guildId}/channels`
  async function ensure(name: string, type: number, parentId: string | null) {
    const matches = channels.filter(channel => channel.type === type && channel.name === name && channel.parentId === parentId)
    if (matches.length > 1) throw new Error(`More than one “${name}” exists under the same category. Choose unique room names before running /setup again.`)
    return matches[0]?.id ?? write(rt, guildChannels, { name, type, ...(parentId && { parent_id: parentId }) }, member.userId)
  }
  try {
    const categoryId = await ensure(categoryName, 4, null)
    const channelId = await ensure(textName, 0, categoryId)
    const voiceId = await ensure(voiceName, 2, categoryId)
    const access = await canPost(channelId)
    if (!access) return { panel: null, content: t(`ใน <#${channelId}> Prism ต้องมีสิทธิ์ View Channel, Manage Channels, Send Messages, Manage Messages, Embed Links และ Read Message History แก้สิทธิ์แล้วพิมพ์ /setup อีกครั้ง`, `In <#${channelId}>, Prism needs View Channel, Manage Channels, Send Messages, Manage Messages, Embed Links and Read Message History. Update the permissions and run /setup again.`) }
    const path = `/channels/${channelId}/messages`
    let messageId: string | null = null
    if (saved?.channelId === channelId) {
      const current = await rt.discord(path + '/' + saved.messageId)
      await current.body?.cancel().catch(() => {})
      if (current.ok) messageId = saved.messageId
      else if (current.status !== 404) return { panel: null, content: t('Prism ตรวจแผงเพลงเดิมไม่ได้ ลอง /setup อีกครั้งในอีกสักครู่', 'Prism couldn’t check the existing panel. Try /setup again shortly.') }
    }
    if (!messageId) {
      const history = await rt.discord(path + '?limit=25')
      if (!history.ok) {
        await history.body?.cancel().catch(() => {})
        return { panel: null, content: t('Prism ตรวจหาแผงเพลงไม่ได้ ตรวจสิทธิ์ของห้องแล้วลองใหม่', 'Prism couldn’t check for the music panel. Check the room permissions and try again.') }
      }
      const rows: unknown = await history.json()
      if (!Array.isArray(rows)) return { panel: null, content: t('Discord ไม่ส่งประวัติข้อความของห้องเพลงมา ลอง /setup อีกครั้ง', 'Discord didn’t return the music room history. Try /setup again.') }
      const existing: unknown = rows.find(item => isRecord(item) && isSnowflake(item.id) && isRecord(item.author) && item.author.id === rt.botId
        && ((Array.isArray(item.embeds) && item.embeds.some(embed => isRecord(embed) && isRecord(embed.footer) && embed.footer.text === marker))
          || (Array.isArray(item.components) && item.components.some(component => isRecord(component) && component.type === 17 && Array.isArray(component.components)
            && component.components.some(child => isRecord(child) && child.type === 10 && child.content === caption)))))
      messageId = isRecord(existing) && isSnowflake(existing.id) ? existing.id : await write(rt, path, {
        flags: 32768,
        components: [{ type: 17, accent_color: 0xb99af7, components: [
          { type: 10, content: `-# Prism Music · ห้องเพลง\n### พิมพ์ชื่อเพลงหรือวางลิงก์ในห้องนี้เพื่อเล่น\nType a song name or paste a link in this channel to play.\n-# เข้า <#${voiceId}> ก่อน แล้วพิมพ์ชื่อเพลงหรือกดปุ่มขอเพลง · Join <#${voiceId}> first.` },
          { type: 12, items: [{ media: { url: artwork + 'prism-music-banner.webp' }, description: 'Prism Music banner' }] },
          { type: 14, divider: true, spacing: 1 },
          { type: 1, components: [
            { type: 2, style: 1, label: 'ขอเพลง · Request a song', custom_id: 'prism:music:request' },
            { type: 2, style: 5, label: 'เข้าห้องเสียง · Voice room', url: `https://discord.com/channels/${guildId}/${voiceId}` },
          ] },
          { type: 10, content: caption },
        ] }],
        allowed_mentions: { parse: [] }, nonce: nonceFor('music-setup', guildId, channelId, saved?.messageId ?? ''), enforce_nonce: true,
      }, member.userId)
    }
    const panel = { channelId, messageId }
    const pointer = `Prism Music panel: ${messageId}`
    const lines = access.topic ? access.topic.split('\n') : []
    const topic = [...lines.filter(line => !/^Prism Music panel: \d{17,20}$/.test(line)), pointer].join('\n')
    if (access.topic !== topic) {
      if (topic.length > 1_024) return { panel, content: t(`แผงเพลงอยู่ใน <#${channelId}> แล้ว ย่อหัวข้อห้อง (topic) แล้วพิมพ์ /setup อีกครั้ง เพื่อให้ Prism อัปเดตแผงระหว่างเล่นเพลงได้`, `The panel is in <#${channelId}>. Shorten the room topic and run /setup again so Prism can update that panel during playback.`) }
      const updated = await rt.discord(`/channels/${channelId}`, {
        method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ topic }),
      }).catch(() => null)
      await updated?.body?.cancel().catch(() => {})
      if (!updated?.ok) return { panel, content: t(`แผงเพลงอยู่ใน <#${channelId}> แล้ว แต่ Prism ผูกแผงไว้อัปเดตระหว่างเล่นไม่ได้ ตรวจสิทธิ์ Manage Channels แล้วพิมพ์ /setup อีกครั้ง`, `The panel is in <#${channelId}>. Prism couldn’t link it for playback updates. Check Manage Channels and run /setup again.`) }
    }
    return { panel, content: t(`ตั้งค่าห้องเพลงแล้วที่ <#${channelId}> เข้า <#${voiceId}> แล้วพิมพ์ชื่อเพลงใน <#${channelId}> เพื่อเล่น`, `Prism Music is set up in <#${channelId}>. Join <#${voiceId}>, then type a song name in <#${channelId}> to play it.`)
      + `\nhttps://discord.com/channels/${guildId}/${channelId}/${messageId}` }
  } catch (error) {
    const content = error instanceof Error && /^(?:Discord|More than one)/.test(error.message)
      ? t(setupErrorThai(error.message), error.message) : t('Prism ตั้งค่าไม่เสร็จ พิมพ์ /setup อีกครั้งเพื่อทำต่อ', 'Prism couldn’t finish the setup. Run /setup again to recover.')
    return { panel: null, content }
  }
}

export async function handleMusicSetup(rt: Runtime, ctx: InteractionContext, bot: { discordBotId: string; discordBotToken: string }) {
  if (ctx.member.bot || !(has(ctx.member.permissions, p.MANAGE_CHANNELS) || has(ctx.member.permissions, p.ADMINISTRATOR))) return 'You need Manage Channels to run /setup.'
  // Empty PRISM_MUSIC_GUILD_IDS: every server, as on the worker. Set: only those servers.
  const limited = process.env.PRISM_MUSIC_GUILD_IDS?.split(',').map(id => id.trim()).filter(Boolean) ?? []
  if (limited.length && !limited.includes(ctx.guildId)) return 'Prism Music isn’t enabled for this server.'
  const { guildId } = ctx
  return database(rt.config).begin(async tx => {
    const [lock] = await tx<{ acquired: boolean }[]>`select pg_try_advisory_xact_lock(hashtextextended('prism:music-setup:' || ${guildId}, 0)) as acquired`
    if (!lock?.acquired) return 'Music setup is already running. Wait a moment and try again.'
    const [saved] = await tx<{ panel: unknown }[]>`select settings_json->'musicSetup' as panel from prism.guilds where guild_id = ${guildId}`
    const value = saved?.panel
    const current = isRecord(value) && isSnowflake(value.channelId) && isSnowflake(value.messageId) ? { channelId: value.channelId, messageId: value.messageId } : null
    const result = await provisionMusicRooms(rt, ctx, current, () => readSetupContext(bot, guildId, ctx.member.userId), async channelId => {
      const [context, response] = await Promise.all([
        readChannelPermissionContext(bot, guildId, ctx.member.userId), rt.discord(`/channels/${channelId}`),
      ])
      if (!response.ok) { await response.body?.cancel().catch(() => {}); return null }
      const channel: unknown = await response.json()
      if (!context || !isRecord(channel) || channel.guild_id !== guildId || !Array.isArray(channel.permission_overwrites)) return null
      const botBits = channelPermissions(guildId, rt.botId, context.botRoles, context.roles, channel.permission_overwrites)
      const memberBits = channelPermissions(guildId, ctx.member.userId, context.viewerRoles, context.roles, channel.permission_overwrites)
      return (ctx.member.userId === context.ownerId || has(memberBits, p.VIEW_CHANNEL))
        && has(botBits, p.VIEW_CHANNEL | p.MANAGE_CHANNELS | p.SEND_MESSAGES | p.MANAGE_MESSAGES | p.EMBED_LINKS | p.READ_MESSAGE_HISTORY)
        ? { topic: typeof channel.topic === 'string' ? channel.topic : '' } : null
    })
    if (result.panel) await tx`
      insert into prism.guilds (guild_id, name, settings_json)
      values (${guildId}, ${guildId}, jsonb_build_object('musicSetup', ${tx.json(result.panel)}::jsonb))
      on conflict (guild_id) do update set settings_json = prism.guilds.settings_json || excluded.settings_json
    `
    return result.content
  })
}

// Thai versions of the setup errors thrown above. Unknown messages stay in English.
function setupErrorThai(message: string) {
  const retry = /^Discord is rate-limiting setup\. Retry in (\d+) seconds\.$/.exec(message)
  if (retry) return `Discord จำกัดจำนวนคำขออยู่ ลองใหม่ในอีก ${retry[1]} วินาที`
  const duplicate = /^More than one “(.+)” exists under the same category\./.exec(message)
  if (duplicate) return `มีห้องชื่อ “${duplicate[1]}” มากกว่าหนึ่งห้องในหมวดเดียวกัน ตั้งชื่อห้องไม่ให้ซ้ำแล้วพิมพ์ /setup อีกครั้ง`
  return ({
    'Discord is rate-limiting setup. Try again shortly.': 'Discord จำกัดจำนวนคำขออยู่ ลองใหม่อีกสักครู่',
    'Discord rejected a setup action. Check Prism’s permissions and channel limits.': 'Discord ปฏิเสธการตั้งค่า ตรวจสิทธิ์ของ Prism และจำนวนห้องที่สร้างได้',
    'Discord did not confirm the setup action. Run /setup again to recover.': 'Discord ไม่ยืนยันการตั้งค่า พิมพ์ /setup อีกครั้งเพื่อทำต่อ',
  } as Record<string, string>)[message] ?? message
}

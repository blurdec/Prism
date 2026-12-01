import { ChannelType, OverwriteType, PermissionFlagsBits as P, Status } from 'discord.js'

const privateAccess = P.ViewChannel | P.Connect | P.Speak
const controls = [P.ViewChannel, P.Connect, P.Speak, P.ManageChannels, P.ManageRoles, P.MoveMembers]

export function voiceDiscord(client) {
  const guild = id => client.guilds.cache.get(id)
  const channelOf = (id, memberId) => guild(id)?.voiceStates.cache.get(memberId)?.channelId

  return {
    channelOf,
    occupied: (id, channelId) => guild(id)?.voiceStates.cache.some(state => state.channelId === channelId) ?? false,
    ready: id => client.isReady() && guild(id)?.available && guild(id)?.shard.status === Status.Ready,
    async voiceExists(id, channelId) {
      const channel = await guild(id).channels.fetch(channelId, { force: true }).catch(error => {
        if (error.code !== 10003) throw error
        return null
      })
      return channel?.type === ChannelType.GuildVoice
    },
    async create(id, ownerId, name, categoryId) {
      const server = guild(id)
      const channel = await server.channels.create({
        name, type: ChannelType.GuildVoice, parent: categoryId ?? undefined,
        permissionOverwrites: [
          { id: server.id, type: OverwriteType.Role, deny: P.ViewChannel | P.Connect },
          { id: ownerId, type: OverwriteType.Member, allow: privateAccess },
          { id: client.user.id, type: OverwriteType.Member, allow: privateAccess },
        ],
        reason: 'Prism temporary voice room',
      })
      return channel.id
    },
    async move(id, ownerId, channelId) {
      await guild(id).members.edit(ownerId, { channel: channelId, reason: 'Prism join-to-create voice' })
    },
    async remove(id, channelId) {
      await guild(id).channels.delete(channelId, 'Prism temporary voice room is empty').catch(error => {
        if (error.code !== 10003) throw error
      })
    },
  }
}

export async function runVoiceCommand(interaction, store) {
  const { guild, user, options } = interaction
  const subcommand = options.getSubcommand()
  const settings = store.get(guild.id)
  if (subcommand === 'setup' || subcommand === 'off') {
    if (!interaction.memberPermissions?.has(P.ManageGuild)) return 'ต้องมีสิทธิ์ Manage Server เพื่อเปลี่ยนการตั้งค่านี้'
    if (subcommand === 'off') {
      store.update(guild.id, current => { current.lobbyId = null; current.categoryId = null })
      return 'ปิดการสร้างห้องใหม่แล้ว ห้องที่เปิดอยู่จะปิดเองเมื่อไม่มีคน'
    }
    const lobbyId = options.getChannel('lobby', true).id
    const lobby = await guild.channels.fetch(lobbyId, { force: true })
    if (lobby?.type !== ChannelType.GuildVoice) return 'เลือกห้องเสียงปกติสำหรับเป็นห้องสร้างห้อง'
    if (Object.hasOwn(settings.rooms, lobbyId)) return 'เลือกห้องเสียงถาวรในเซิร์ฟเวอร์'
    const categoryId = options.getChannel('category')?.id ?? lobby.parentId
    const category = categoryId ? await guild.channels.fetch(categoryId, { force: true }) : null
    const bot = guild.members.me ?? await guild.members.fetchMe()
    if (!bot.permissions.has(controls)
      || !lobby.permissionsFor(bot)?.has([P.ViewChannel, P.Connect, P.MoveMembers])
      || (categoryId && (category?.type !== ChannelType.GuildCategory || !category.permissionsFor(bot)?.has([P.ViewChannel, P.ManageChannels])))) {
      return 'ให้ Prism มีสิทธิ์ View Channel, Connect, Speak, Move Members, Manage Channels และ Manage Roles และตรวจสิทธิ์ของห้องกับหมวดที่เลือก'
    }
    store.update(guild.id, current => { current.lobbyId = lobbyId; current.categoryId = categoryId })
    return `เปิดระบบแล้ว เข้า <#${lobbyId}> เพื่อสร้างห้องเสียงส่วนตัว`
  }

  const channelId = guild.voiceStates.cache.get(user.id)?.channelId
  if (!channelId || settings.rooms[channelId] !== user.id) {
    return 'เข้าไปอยู่ในห้องเสียงส่วนตัวที่คุณเป็นเจ้าของก่อนใช้คำสั่งนี้'
  }
  const channel = await guild.channels.fetch(channelId)
  if (channel?.type !== ChannelType.GuildVoice) return 'ห้องเสียงนี้ถูกปิดไปแล้ว'
  if (subcommand === 'rename') {
    const name = options.getString('name', true).replace(/[\p{Cc}\p{Cf}]/gu, '').trim()
    if (!name) return 'กรุณาใส่ชื่อห้อง'
    await channel.setName(name, 'Prism temporary room owner')
    return 'เปลี่ยนชื่อห้องแล้ว'
  }
  if (subcommand === 'limit') {
    const limit = options.getInteger('people', true)
    await channel.setUserLimit(limit, 'Prism temporary room owner')
    return limit ? `จำกัดผู้ใช้ในห้องไว้ที่ ${limit} คน` : 'ห้องนี้ไม่จำกัดจำนวนคน'
  }
  const member = options.getUser('member', true)
  if (member.id === user.id) return 'คุณเข้าห้องนี้ได้อยู่แล้ว'
  if (!await guild.members.fetch(member.id).catch(error => {
    if (error.code !== 10007) throw error
    return null
  })) return 'เลือกสมาชิกของเซิร์ฟเวอร์นี้'
  await channel.permissionOverwrites.edit(member.id, { ViewChannel: true, Connect: true, Speak: true },
    { type: OverwriteType.Member, reason: 'Prism temporary room owner invitation' })
  return `เพิ่มสิทธิ์เข้า <#${channelId}> ให้สมาชิกที่เลือกแล้ว ส่งลิงก์ห้องให้เพื่อนเพื่อชวนเข้ามาได้เลย`
}

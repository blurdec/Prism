import { ChannelType, OverwriteType, PermissionFlagsBits as P } from 'discord.js'
import { readTicketTopic, ticketTopic } from './ticket-topic.mjs'

export const ticketButton = 'prism:ticket:open'
const canRead = P.ViewChannel | P.SendMessages | P.ReadMessageHistory
const readTicket = channel => channel?.type === ChannelType.GuildText ? readTicketTopic(channel.topic) : null
const canManage = interaction => interaction.memberPermissions?.has(P.ManageGuild)
const staff = (interaction, ticket) => canManage(interaction) || interaction.member.roles.cache.has(ticket.roleId)

function overwrites(guild, { ownerId, roleId, state }) {
  return [
    { id: guild.id, type: OverwriteType.Role, deny: P.ViewChannel },
    { id: roleId, type: OverwriteType.Role, allow: canRead },
    { id: guild.client.user.id, type: OverwriteType.Member, allow: canRead },
    state === 'closed'
      ? { id: ownerId, type: OverwriteType.Member, deny: P.ViewChannel }
      : { id: ownerId, type: OverwriteType.Member, allow: canRead },
  ]
}

export function createTickets(db) {
  const get = db.prepare('SELECT category_id, role_id FROM ticket_settings WHERE guild_id = ?')
  const set = db.prepare(`
    INSERT INTO ticket_settings VALUES (?, ?, ?) ON CONFLICT (guild_id)
    DO UPDATE SET category_id = excluded.category_id, role_id = excluded.role_id
  `)

  async function open(interaction) {
    const { guild, user } = interaction
    const config = get.get(guild.id)
    if (!config) return 'ผู้ดูแลต้องตั้งค่าระบบด้วย /ticket setup ก่อน'
    const channels = await guild.channels.fetch()
    const existing = channels.find(channel => {
      const ticket = readTicket(channel)
      return ticket?.ownerId === user.id && ticket.state === 'open'
    })
    if (existing) return `คุณมีทิกเก็ตเปิดอยู่แล้วที่ <#${existing.id}>`
    const category = channels.get(config.category_id)
    const roles = await guild.roles.fetch()
    if (category?.type !== ChannelType.GuildCategory || !roles.has(config.role_id)) {
      return 'ไม่พบหมวดหรือบทบาทของทีมซัพพอร์ต ให้ผู้ดูแลตั้งค่าใหม่'
    }
    const bot = guild.members.me ?? await guild.members.fetchMe()
    if (!category.permissionsFor(bot)?.has([P.ViewChannel, P.ManageChannels, P.ManageRoles])
      || !bot.permissions.has([P.ViewChannel, P.SendMessages, P.ReadMessageHistory, P.ManageChannels, P.ManageRoles])) {
      return 'Prism ต้องมีสิทธิ์เข้าถึงหมวด จัดการห้องและสิทธิ์ ส่งข้อความ และอ่านประวัติ'
    }
    const ticket = { ownerId: user.id, roleId: config.role_id, state: 'open', claimedBy: '-' }
    const channel = await guild.channels.create({
      name: `ticket-${user.id.slice(-8)}`, type: ChannelType.GuildText, parent: category.id,
      topic: ticketTopic(ticket), permissionOverwrites: overwrites(guild, ticket), reason: 'Prism support ticket',
    })
    await channel.send({ content: 'แจ้งรายละเอียดที่ต้องการความช่วยเหลือในห้องนี้ได้เลย ทีมดูแลใช้ /ticket claim เพื่อรับเรื่อง', allowedMentions: { parse: [] } })
      .catch(error => console.error('Prism ticket greeting:', error?.code ?? error?.name))
    return `เปิดทิกเก็ตแล้วที่ <#${channel.id}>`
  }

  async function run(interaction) {
    const { guild, options, user } = interaction
    const command = options.getSubcommand()
    if (command === 'setup') {
      if (!canManage(interaction)) return 'ต้องมีสิทธิ์ Manage Server'
      const category = options.getChannel('category', true)
      const role = options.getRole('staff-role', true)
      if (category.type !== ChannelType.GuildCategory || role.id === guild.id) return 'เลือกหมวดทิกเก็ตและบทบาทเฉพาะทีมดูแล'
      set.run(guild.id, category.id, role.id)
      return 'บันทึกแล้ว ใช้ /ticket panel ในห้องที่สมาชิกเข้าได้เพื่อวางปุ่มเปิดทิกเก็ต'
    }
    if (command === 'panel') {
      if (!canManage(interaction)) return 'ต้องมีสิทธิ์ Manage Server'
      if (!get.get(guild.id)) return 'ตั้งค่าระบบด้วย /ticket setup ก่อน'
      const channel = await guild.channels.fetch(options.getChannel('channel', true).id)
      if (channel?.type !== ChannelType.GuildText) return 'เลือกห้องข้อความสำหรับวางปุ่ม'
      await channel.send({
        content: '🎫 **Prism Support**\nกดปุ่มเพื่อเปิดห้องคุยส่วนตัวกับทีมดูแล',
        components: [{ type: 1, components: [{ type: 2, style: 1, label: 'เปิดทิกเก็ต', custom_id: ticketButton }] }],
        allowedMentions: { parse: [] },
      })
      return `วางปุ่มแล้วที่ <#${channel.id}>`
    }
    if (command === 'open') return open(interaction)

    const channel = await guild.channels.fetch(interaction.channelId, { force: true })
    const ticket = readTicket(channel)
    if (!ticket || ticket.state !== 'open') return 'ใช้คำสั่งนี้ในทิกเก็ตที่เปิดอยู่'
    if (command === 'claim') {
      if (!staff(interaction, ticket)) return 'คำสั่งนี้สำหรับทีมดูแล'
      if (ticket.claimedBy !== '-') return 'ทิกเก็ตนี้มีคนรับเรื่องแล้ว'
      await channel.setTopic(ticketTopic({ ...ticket, claimedBy: user.id }), 'Prism ticket claim')
      await channel.send({ content: `<@${user.id}> รับเรื่องแล้ว`, allowedMentions: { parse: [] } })
        .catch(error => console.error('Prism ticket claim notice:', error?.code ?? error?.name))
      return 'รับเรื่องแล้ว'
    }
    if (command === 'close') {
      if (ticket.ownerId !== user.id && !staff(interaction, ticket)) return 'เฉพาะผู้เปิดทิกเก็ตและทีมดูแลที่ปิดห้องได้'
      const closed = { ...ticket, state: 'closed' }
      const roles = await guild.roles.fetch()
      const permissions = overwrites(guild, closed).filter(entry => entry.id !== closed.roleId || roles.has(closed.roleId))
      await channel.edit({ name: `closed-${ticket.ownerId.slice(-8)}`, topic: ticketTopic(closed), permissionOverwrites: permissions, reason: 'Prism ticket closed' })
      return 'ปิดทิกเก็ตแล้ว ประวัติยังอยู่ในห้องสำหรับทีมดูแล'
    }
  }

  return { run, open }
}

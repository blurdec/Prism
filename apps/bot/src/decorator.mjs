import { randomUUID } from 'node:crypto'
import { OverwriteType, PermissionFlagsBits as P } from 'discord.js'
import { applyRoomPlan, getTheme, planFingerprint, planRooms } from './themes.mjs'

const previewMs = 5 * 60_000
export const decoratorButtonPrefix = 'prism:decorator:'
const ownerKey = interaction => `${interaction.guildId}:${interaction.user.id}`

function formatPlan(theme, plan) {
  const labels = { reuse: 'ใช้เดิม', create: 'สร้างใหม่', blocked: 'ข้าม' }
  const lines = plan.map(item =>
    `${item.parent ? '　' : ''}${item.type === 4 ? '📁' : item.type === 2 ? '🔊' : '#'} ${item.name} · ${labels[item.status]}${item.reason ? ` (${item.reason})` : ''}`,
  )
  return [`**ธีม ${theme.name}**`, ...lines].join('\n')
}

export function createDecorator(serialize) {
  const previews = new Map()

  async function buildPlan(guild, theme, roleId) {
    const channels = [...(await guild.channels.fetch()).values()].filter(Boolean)
    return planRooms(theme, channels, { guildId: guild.id, botId: guild.client.user.id, roleId })
  }

  async function preview(interaction) {
    const { guild, options } = interaction
    if (!interaction.memberPermissions?.has(P.ManageGuild)) return interaction.editReply('ต้องมีสิทธิ์ Manage Server เพื่อจัดห้อง')
    const theme = getTheme(options.getString('theme', true), options.getString('locale') ?? 'th')
    if (!theme) return interaction.editReply('กรุณาเลือกธีมอีกครั้ง')
    const selectedRole = options.getRole('staff-role')
    if (selectedRole?.id === guild.id) return interaction.editReply('เลือกเฉพาะบทบาททีมดูแล ห้ามใช้ @everyone')

    const roleId = selectedRole?.id
    const plan = await buildPlan(guild, theme, roleId)
    const content = formatPlan(theme, plan)
    const key = ownerKey(interaction)
    previews.delete(key)
    if (!plan.some(item => item.status === 'create')) return interaction.editReply(content)

    const now = Date.now()
    for (const [key, pending] of previews) {
      if (pending.expiresAt <= now) previews.delete(key)
    }
    const nonce = randomUUID()
    previews.set(key, { nonce, expiresAt: now + previewMs, theme, roleId, fingerprint: planFingerprint(plan) })
    return interaction.editReply({
      content: `${content}\n\nกดยืนยันภายใน 5 นาทีเพื่อสร้างห้องใหม่`,
      allowedMentions: { parse: [] },
      components: [{ type: 1, components: [
        { type: 2, style: 3, custom_id: `${decoratorButtonPrefix}${nonce}`, label: 'ยืนยันสร้างห้อง' },
      ] }],
    })
  }

  async function confirm(interaction) {
    const key = ownerKey(interaction)
    const pending = previews.get(key)
    if (!interaction.memberPermissions?.has(P.ManageGuild) || !pending
      || interaction.customId !== decoratorButtonPrefix + pending.nonce || Date.now() >= pending.expiresAt) {
      await interaction.reply({ content: 'พรีวิวนี้หมดอายุหรือเปิดโดยคนอื่น ใช้ /decorator preview อีกครั้ง', flags: 64 })
      return
    }
    previews.delete(key)
    await interaction.deferUpdate()
    const { guild } = interaction
    const result = await serialize(guild.id, async () => {
      if (pending.roleId) {
        const roles = await guild.roles.fetch()
        if (!roles.has(pending.roleId)) return 'บทบาททีมดูแลนี้ใช้ไม่ได้แล้ว กรุณาดูพรีวิวใหม่'
      }
      const bot = guild.members.me ?? await guild.members.fetchMe()
      const plan = await buildPlan(guild, pending.theme, pending.roleId)
      if (planFingerprint(plan) !== pending.fingerprint) return 'โครงสร้างห้องเปลี่ยนแล้ว กรุณาดูพรีวิวใหม่ก่อนสร้าง'
      const needsStaffPrivacy = plan.some(item => item.status === 'create' && item.restricted)
      if (!bot.permissions.has(P.ManageChannels)
        || (needsStaffPrivacy && !bot.permissions.has([P.ManageRoles, P.ViewChannel]))) {
        return 'ต้องให้ Prism มีสิทธิ์ Manage Channels และเพิ่ม Manage Roles กับ View Channel หากสร้างห้องทีมดูแล'
      }

      const { created, failed, error } = await applyRoomPlan(plan, async (item, parentId) => {
        const options = { name: item.name, type: item.type, parent: parentId ?? undefined, reason: 'Prism server theme' }
        if (item.restricted) {
          options.permissionOverwrites = [
            { id: guild.id, type: OverwriteType.Role, deny: P.ViewChannel },
            { id: pending.roleId, type: OverwriteType.Role, allow: P.ViewChannel },
            { id: guild.client.user.id, type: OverwriteType.Member, allow: P.ViewChannel },
          ]
        }
        return (await guild.channels.create(options)).id
      })
      if (failed) {
        console.error('Prism decorator stopped:', error?.code ?? error?.name ?? 'UnknownError')
        return `สร้างแล้ว ${created} รายการ หยุดที่ **${failed}** ตรวจสิทธิ์และพื้นที่ว่างของเซิร์ฟเวอร์ แล้วใช้ /decorator preview เพื่อทำต่อ`
      }
      return `จัดธีม **${pending.theme.name}** แล้ว สร้างใหม่ ${created} รายการ`
    })
    return interaction.editReply({ content: result, components: [], allowedMentions: { parse: [] } })
  }

  return { preview, confirm }
}

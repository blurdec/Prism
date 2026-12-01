import { cardOdds, drawCard, rarityDetails } from '../../web/components/cards/catalog.ts'
import { communityCommands } from '../../web/lib/discord/community-commands.ts'

const refreshId = 'neon:status:refresh'
const modalId = 'neon:status:open-modal'
const submitId = 'neon:status:submit-modal'
const statusMessage = {
  content: 'Prism รับคำสั่งผ่าน Discord Gateway สำเร็จ',
  allowedMentions: { parse: [] },
  components: [{ type: 1, components: [
    { type: 2, style: 2, label: 'ตรวจอีกครั้ง', custom_id: refreshId },
    { type: 2, style: 2, label: 'ตรวจ Modal', custom_id: modalId },
  ] }],
}
const site = 'https://prism-bot-community.vercel.app'

export async function runCommunityCommand(interaction, reply) {
  if (interaction.isChatInputCommand()) {
    if (['prism-status', 'neon-status'].includes(interaction.commandName)) {
      await reply(interaction, statusMessage)
      return true
    }
    if (interaction.commandName === communityCommands.help.name) {
      await reply(interaction, [
        '💎 **คู่มือ Prism**',
        '/voice — ตั้งค่าหรือควบคุมห้องเสียงส่วนตัว',
        '/decorator preview — พรีวิวและจัดห้องตามธีม (ผู้ดูแล)',
        '/ticket — เปิดและจัดการทิกเก็ต',
        '/daily, /gacha, /inventory — รับเครดิตและสะสมการ์ด',
        '/music tracks — ดูเพลงที่เปิดได้',
        '/gacha-preview — ทดลองเปิดแพ็ก Holo ฟรี',
        '/prism-status — ตรวจการตอบกลับของบอท',
        `คู่มือคำสั่ง <${site}/commands>`,
      ].join('\n'))
      return true
    }
    if (interaction.commandName === communityCommands.gacha.name) {
      const card = drawCard('holo')
      const odds = new Intl.NumberFormat('th-TH', { maximumFractionDigits: 2 }).format(cardOdds(card, 'holo'))
      await reply(interaction, [
        '✨ **เปิดแพ็ก Holo · โหมดทดลอง**',
        `**${card.name}** · ${card.thai}`,
        `ระดับ **${rarityDetails[card.rarity].label}** · โอกาสได้การ์ดใบนี้ ${odds}%`,
        card.description,
        'เปิดฟรี ผลสุ่มจะไม่ถูกบันทึกลงคลัง',
        `คลังการ์ดและอัตราสุ่ม <${site}/cards>`,
      ].join('\n'))
      return true
    }
  }
  if (interaction.isButton() && interaction.customId === refreshId) {
    await interaction.update(statusMessage)
    return true
  }
  if (interaction.isButton() && interaction.customId === modalId) {
    await interaction.showModal({
      custom_id: submitId, title: 'ทดสอบ Modal ของ Prism',
      components: [{ type: 18, label: 'พิมพ์ Prism เพื่อยืนยัน', component: {
        type: 4, custom_id: 'confirmation', style: 1, min_length: 5, max_length: 5, required: true,
      } }],
    })
    return true
  }
  if (interaction.isModalSubmit() && interaction.customId === submitId) {
    const confirmation = interaction.fields.getTextInputValue('confirmation').toLowerCase()
    await reply(interaction, ['prism', 'neon'].includes(confirmation) ? 'Prism ได้รับ Modal สำเร็จ' : 'กรุณาพิมพ์ Prism')
    return true
  }
  return false
}

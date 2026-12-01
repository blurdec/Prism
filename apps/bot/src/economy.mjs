import { cardPool, drawCard, rarityDetails } from '../../web/components/cards/catalog.ts'

export const dailyCredits = 120
export const packCost = 60
const th = new Intl.NumberFormat('th-TH')
export const bangkokDay = (time = Date.now()) => new Date(time + 7 * 60 * 60_000).toISOString().slice(0, 10)

export function createEconomy(db) {
  const wallet = db.prepare('SELECT balance FROM wallets WHERE guild_id = ? AND user_id = ?')
  const daily = db.prepare(`
    INSERT INTO wallets (guild_id, user_id, balance, last_daily) VALUES (?, ?, ?, ?)
    ON CONFLICT (guild_id, user_id) DO UPDATE SET balance = balance + excluded.balance, last_daily = excluded.last_daily
    WHERE wallets.last_daily IS NULL OR wallets.last_daily < excluded.last_daily
  `)
  const debit = db.prepare('UPDATE wallets SET balance = balance - ? WHERE guild_id = ? AND user_id = ? AND balance >= ?')
  const prior = db.prepare('SELECT guild_id, user_id, card_id FROM card_pulls WHERE interaction_id = ?')
  const record = db.prepare('INSERT INTO card_pulls (interaction_id, guild_id, user_id, card_id) VALUES (?, ?, ?, ?)')
  const owned = db.prepare('SELECT card_id, COUNT(*) AS copies FROM card_pulls WHERE guild_id = ? AND user_id = ? GROUP BY card_id')
  const ranking = db.prepare('SELECT user_id, balance FROM wallets WHERE guild_id = ? AND balance > 0 ORDER BY balance DESC, user_id LIMIT 10')
  const balance = (guildId, userId) => wallet.get(guildId, userId)?.balance ?? 0

  function draw(guildId, userId, interactionId) {
    db.exec('BEGIN IMMEDIATE')
    try {
      const existing = prior.get(interactionId)
      let card
      if (existing) {
        if (existing.guild_id !== guildId || existing.user_id !== userId) throw new Error('Interaction ownership mismatch')
        card = cardPool.find(item => item.id === existing.card_id)
        if (!card) throw new Error('Recorded card is missing from the catalog')
      } else if (debit.run(packCost, guildId, userId, packCost).changes) {
        card = drawCard('holo')
        record.run(interactionId, guildId, userId, card.id)
      }
      db.exec('COMMIT')
      return card ?? null
    } catch (error) {
      db.exec('ROLLBACK')
      throw error
    }
  }

  return {
    balance, draw,
    claim: (guildId, userId, day = bangkokDay()) => daily.run(guildId, userId, dailyCredits, day).changes > 0,
    inventory: (guildId, userId) => new Map(owned.all(guildId, userId).map(row => [row.card_id, row.copies])),
    leaderboard: guildId => ranking.all(guildId),
  }
}

export function economyReply(interaction, economy) {
  const guild = interaction.guildId
  const user = interaction.user.id
  switch (interaction.commandName) {
    case 'balance':
      return `💎 เครดิต Prism คงเหลือ **${th.format(economy.balance(guild, user))}**`
    case 'daily':
      return economy.claim(guild, user)
        ? `🎁 รับ **${dailyCredits} เครดิต** แล้ว · ยอดคงเหลือ ${th.format(economy.balance(guild, user))}`
        : 'วันนี้รับเครดิตแล้ว รับรอบใหม่ได้หลังเที่ยงคืนเวลาไทย'
    case 'gacha': {
      const card = economy.draw(guild, user, interaction.id)
      if (!card) return `ใช้ ${packCost} เครดิตต่อแพ็ก ลองรับเครดิตด้วย /daily`
      return `✨ ได้ **${card.name}** · ${card.thai}\nระดับ **${rarityDetails[card.rarity].label}** · เก็บลง /inventory แล้ว\nคงเหลือ ${th.format(economy.balance(guild, user))} เครดิต`
    }
    case 'inventory': {
      const owned = economy.inventory(guild, user)
      const list = cardPool.filter(card => owned.has(card.id)).map(card =>
        `• **${card.name}** · ${rarityDetails[card.rarity].label} ×${owned.get(card.id)}`,
      )
      return list.length ? ['🃏 **คลังการ์ดของคุณ**', ...list].join('\n') : 'คลังยังว่าง ลองเปิดแพ็กด้วย /gacha'
    }
    case 'leaderboard': {
      const rows = economy.leaderboard(guild)
      return rows.length
        ? ['🏆 **อันดับเครดิต Prism**', ...rows.map((row, rank) => `${rank + 1}. <@${row.user_id}> · ${th.format(row.balance)} เครดิต`)].join('\n')
        : 'ยังไม่มีสมาชิกที่มีเครดิตในเซิร์ฟเวอร์นี้'
    }
  }
}

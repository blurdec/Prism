import { dirname, join } from 'node:path'
import { Client, Events, GatewayIntentBits, MessageFlags } from 'discord.js'
import { createDecorator, decoratorButtonPrefix } from './decorator.mjs'
import { voiceDiscord, runVoiceCommand } from './discord-voice.mjs'
import { openVoiceStore, serializeByGuild } from './state.mjs'
import { createVoiceRooms } from './voice.mjs'
import { runCommunityCommand } from './community.mjs'
import { openDatabase } from './database.mjs'
import { createEconomy, economyReply } from './economy.mjs'
import { createTickets, ticketButton } from './tickets.mjs'
import { createMusic } from './music.mjs'

const token = process.env.DISCORD_BOT_TOKEN?.trim()
if (!token) {
  console.error('Set DISCORD_BOT_TOKEN in apps/bot/.env before starting Prism.')
  process.exit(1)
}
const statePath = process.env.PRISM_STATE_PATH || './data/voice.json'
const store = openVoiceStore(statePath)
const db = openDatabase(process.env.PRISM_DATABASE_PATH || join(dirname(statePath), 'prism.sqlite'))
const economy = createEconomy(db)
const tickets = createTickets(db)
const music = createMusic(process.env.PRISM_MUSIC_DIR || './music')
const client = new Client({ intents: [GatewayIntentBits.Guilds, GatewayIntentBits.GuildVoiceStates] })
const serialize = serializeByGuild()
const voice = createVoiceRooms(store, voiceDiscord(client))
const decorator = createDecorator(serialize)
const mediaQueue = serializeByGuild()
const commands = new Map([
  ['voice', interaction => serialize(interaction.guildId, () => runVoiceCommand(interaction, store))],
  ['ticket', interaction => serialize(interaction.guildId, () => tickets.run(interaction))],
  ['music', interaction => mediaQueue(interaction.guildId, () => music.run(interaction))],
  ...['balance', 'daily', 'gacha', 'inventory', 'leaderboard'].map(name => [name, interaction => economyReply(interaction, economy)]),
])

const report = (source, error) => console.error(`Prism ${source}:`, error?.code ?? error?.name ?? 'UnknownError')
const reply = (interaction, message) => interaction.reply({
  ...(typeof message === 'string' ? { content: message } : message),
  flags: MessageFlags.Ephemeral,
  allowedMentions: { parse: [] },
})
const voiceWork = (guildId, work) => serialize(guildId, work).catch(error => report('voice', error))

client.once(Events.ClientReady, ready => {
  console.log(`Prism Gateway online as ${ready.user.tag}`)
})
client.on(Events.Error, error => report('client', error))
client.on(Events.VoiceStateUpdate, (before, after) => {
  if (before.channelId === after.channelId) return
  if (before.channel) music.prune(before.channel)
  const guildId = after.guild.id
  if (after.channelId) voice.markOccupied(after.channelId)
  voiceWork(guildId, async () => {
    if (after.channelId && store.get(guildId).lobbyId === after.channelId) {
      const member = after.member ?? await after.guild.members.fetch(after.id)
      if (!member.user.bot) await voice.join(guildId, member.id, after.channelId, member.displayName)
    }
    if (before.channelId && Object.hasOwn(store.get(guildId).rooms, before.channelId)) await voice.sweep(guildId)
  })
})

client.on(Events.InteractionCreate, async interaction => {
  try {
    if (interaction.inCachedGuild()) {
      if (interaction.isChatInputCommand()) {
        const handler = commands.get(interaction.commandName)
        if (handler || interaction.commandName === 'decorator') {
          await interaction.deferReply({ flags: MessageFlags.Ephemeral })
          if (handler) {
            const content = await handler(interaction)
            await interaction.editReply({ content, allowedMentions: { parse: [] } })
          } else await decorator.preview(interaction)
          return
        }
      }
      if (interaction.isButton() && interaction.customId === ticketButton) {
        await interaction.deferReply({ flags: MessageFlags.Ephemeral })
        const content = await serialize(interaction.guildId, () => tickets.open(interaction))
        await interaction.editReply({ content, allowedMentions: { parse: [] } })
        return
      }
      if (interaction.isButton() && interaction.customId.startsWith(decoratorButtonPrefix)) {
        await decorator.confirm(interaction)
        return
      }
    }
    if (await runCommunityCommand(interaction, reply)) return
    if (interaction.isChatInputCommand()) await reply(interaction, 'Prism ยังไม่รองรับคำสั่งนี้ในบริการปัจจุบัน')
  } catch (error) {
    report('interaction', error)
    const content = 'ทำรายการไม่สำเร็จ ตรวจสอบสิทธิ์ของ Prism แล้วลองอีกครั้ง'
    try {
      if (interaction.deferred) await interaction.editReply({ content, components: [] })
      else if (interaction.isRepliable() && !interaction.replied) await reply(interaction, content)
    } catch (responseError) {
      report('interaction response', responseError)
    }
  }
})

const sweepTimer = setInterval(() => {
  if (!client.isReady()) return
  for (const guildId of store.guildIds()) voiceWork(guildId, () => voice.sweep(guildId))
}, 15_000)
sweepTimer.unref()
function stop() {
  clearInterval(sweepTimer)
  music.close()
  client.destroy()
}
process.once('SIGINT', stop)
process.once('SIGTERM', stop)
try {
  await client.login(token)
} catch (error) {
  report('login', error)
  stop()
  process.exitCode = 1
}

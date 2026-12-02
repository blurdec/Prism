import { createReadStream, type ReadStream } from 'node:fs'
import {
  AudioPlayerStatus, createAudioPlayer, createAudioResource, entersState, joinVoiceChannel, NoSubscriberBehavior,
  StreamType, VoiceConnectionStatus, type AudioPlayer, type VoiceConnection,
} from '@discordjs/voice'
import { Client, Events, GatewayIntentBits, PermissionFlagsBits, ChannelType, type Message, type VoiceChannel } from 'discord.js'
import { DAVE_PROTOCOL_VERSION } from '@snazzah/davey'
import { readCatalog, trackByteLimit } from './catalog.js'
import { parseCommand, readWorkerConfig, type Command } from './commands.js'
import { MusicQueue } from './queue.js'

type Session = {
  channelId: string
  connection: VoiceConnection
  player: AudioPlayer
  queue: MusicQueue
  input: ReadStream | null
  disconnectTimer: NodeJS.Timeout | null
}

const client = new Client({ intents: [
  GatewayIntentBits.Guilds, GatewayIntentBits.GuildVoiceStates, GatewayIntentBits.GuildMessages, GatewayIntentBits.MessageContent,
] })
const sessions = new Map<string, Session>()
const busyGuilds = new Set<string>()
const lastCommand = new Map<string, number>()

function disconnect(guildId: string) {
  const session = sessions.get(guildId)
  if (!session) return
  sessions.delete(guildId)
  if (session.disconnectTimer) clearTimeout(session.disconnectTimer)
  session.player.stop(true)
  session.input?.destroy()
  if (session.connection.state.status !== VoiceConnectionStatus.Destroyed) session.connection.destroy()
}

function playNext(guildId: string, session: Session) {
  if (sessions.get(guildId) !== session) return
  if (session.disconnectTimer) clearTimeout(session.disconnectTimer)
  session.disconnectTimer = null
  session.input?.destroy()
  session.input = null

  const request = session.queue.next()
  if (!request) {
    session.disconnectTimer = setTimeout(() => disconnect(guildId), 30_000)
    session.disconnectTimer.unref()
    return
  }

  const input = createReadStream(request.track.path, { end: trackByteLimit - 1 })
  session.input = input
  input.once('error', () => {
    console.error('Could not read a catalog track. Check the read-only media mount.')
    if (session.input === input) session.player.stop(true)
  })
  session.player.play(createAudioResource(input, { inputType: StreamType.OggOpus }))
}

async function connect(channel: VoiceChannel) {
  const { guild } = channel
  const connection = joinVoiceChannel({
    channelId: channel.id,
    guildId: guild.id,
    adapterCreator: guild.voiceAdapterCreator,
    selfMute: false,
    selfDeaf: true,
    daveEncryption: true,
  })
  const player = createAudioPlayer({ behaviors: { noSubscriber: NoSubscriberBehavior.Stop } })
  const session: Session = {
    channelId: channel.id, connection, player, queue: new MusicQueue(), input: null, disconnectTimer: null,
  }
  sessions.set(guild.id, session)

  player.on(AudioPlayerStatus.Idle, () => playNext(guild.id, session))
  player.on('error', () => console.error('The voice player could not decode a catalog track.'))
  connection.on('error', () => {
    console.error('The Discord voice connection failed.')
    disconnect(guild.id)
  })
  connection.once(VoiceConnectionStatus.Disconnected, (_, state) => {
    console.info('Discord voice disconnected (code %s).', 'closeCode' in state ? state.closeCode : 'unknown')
    disconnect(guild.id)
  })
  connection.once(VoiceConnectionStatus.Destroyed, () => disconnect(guild.id))

  try {
    await entersState(connection, VoiceConnectionStatus.Ready, 12_000)
    if (!connection.subscribe(player)) throw new Error('Voice subscription could not be created.')
    return session
  } catch {
    disconnect(guild.id)
    return null
  }
}

async function run() {
  if (!Number.isInteger(DAVE_PROTOCOL_VERSION) || DAVE_PROTOCOL_VERSION < 1) throw new Error('DAVE encryption is unavailable.')
  const config = readWorkerConfig(process.env)
  const catalog = await readCatalog(config.catalogPath)
  const usage = `**Prism Music** · \`${config.prefix} list\`, \`${config.prefix} play <track-id>\`, \`${config.prefix} queue\`, \`${config.prefix} skip\`, \`${config.prefix} stop\``

  async function handle(message: Message<true>, command: Command) {
    const send = (content: string) => message.reply({ content, allowedMentions: { parse: [], repliedUser: false } })
    if (command.type === 'help' || command.type === 'invalid') {
      await send(usage)
      return
    }
    if (command.type === 'list') {
      const ids = [...catalog.keys()].slice(0, 25).map(id => `\`${id}\``).join(', ')
      const extra = catalog.size - 25
      await send(`**Prism Music catalog**\n${ids}${extra > 0 ? `\nAnd ${extra} additional tracks. Ask a server admin for their IDs.` : ''}\nUse \`${config.prefix} play <track-id>\`.`)
      return
    }

    const member = message.member
    const channel = member?.voice.channel
    if (!member || channel?.type !== ChannelType.GuildVoice) {
      await send('Join a regular voice channel before using music commands.')
      return
    }
    const guildId = message.guildId
    let session = sessions.get(guildId)
    if (session && channel.id !== session.channelId) {
      await send('Use music commands from the voice channel where Prism is connected.')
      return
    }
    if (command.type === 'play') {
      const track = catalog.get(command.trackId)
      if (!track) {
        await send(`Track not found. Use \`${config.prefix} list\` to browse the server catalog.`)
        return
      }
      if (!session) {
        const botMember = message.guild.members.me ?? await message.guild.members.fetchMe()
        if (!channel.permissionsFor(botMember)?.has([PermissionFlagsBits.ViewChannel, PermissionFlagsBits.Connect, PermissionFlagsBits.Speak])) {
          await send('Prism needs View Channel, Connect, and Speak permissions for that voice channel.')
          return
        }
        session = await connect(channel) ?? undefined
        if (!session) {
          await send('Could not connect to Discord voice. Check the bot permissions and try again.')
          return
        }
      }
      if (!session.queue.add({ track, requestedBy: member.id })) {
        await send('The music queue is full. Try again after a few tracks play.')
        return
      }
      const alreadyPlaying = session.queue.current !== null
      if (!alreadyPlaying) playNext(guildId, session)
      await send(`${alreadyPlaying ? 'Added to queue' : 'Now playing'}: ${track.title}`)
      return
    }

    if (!session?.queue.current) {
      if (session && command.type === 'stop' && member.permissions.has(PermissionFlagsBits.ManageGuild)) disconnect(guildId)
      await send('There is no track playing.')
      return
    }
    if (command.type === 'queue') {
      const waiting = session.queue.waiting
        .slice(0, 10)
        .map(({ track }, i) => `${i + 1}. ${track.title}`)
        .join('\n')
      await send(`**Now playing**\n${session.queue.current.track.title}\n\n**Up next**\n${waiting || 'No tracks queued.'}`)
      return
    }
    if (member.id !== session.queue.current.requestedBy && !member.permissions.has(PermissionFlagsBits.ManageGuild)) {
      await send('Only the current requester or a server manager can skip or stop playback.')
      return
    }
    if (command.type === 'skip') {
      session.player.stop(true)
      await send(session.queue.current ? `Skipped. Now playing: ${session.queue.current.track.title}` : 'Skipped. The queue is empty.')
      return
    }
    disconnect(guildId)
    await send('Stopped playback and cleared the queue.')
  }

  client.on(Events.MessageCreate, message => {
    if (!message.inGuild() || message.author.bot || message.webhookId || !config.guildIds.has(message.guildId)) return
    const command = parseCommand(message.content, config.prefix)
    if (!command) return

    const key = message.guildId
    const now = Date.now()
    if (busyGuilds.has(key) || now - (lastCommand.get(key) ?? 0) < 600) return
    busyGuilds.add(key)
    lastCommand.set(key, now)
    void handle(message, command).catch(() => {
      console.error('Could not complete a music command. Check the audio catalog and Discord permissions.')
      void message.reply({ content: 'Could not complete the music command.', allowedMentions: { parse: [], repliedUser: false } }).catch(() => {})
    }).finally(() => busyGuilds.delete(key))
  })

  client.on(Events.VoiceStateUpdate, (_, state) => {
    if (state.id !== client.user?.id) return
    const session = sessions.get(state.guild.id)
    if (session && state.channelId !== session.channelId) disconnect(state.guild.id)
  })
  client.once(Events.ClientReady, () => console.info('Prism Music ready. DAVE protocol version %s.', DAVE_PROTOCOL_VERSION))
  client.on(Events.Error, () => console.error('Discord Gateway connection error.'))

  function stop() {
    for (const guildId of sessions.keys()) disconnect(guildId)
    client.destroy()
  }

  process.once('SIGINT', stop)
  process.once('SIGTERM', stop)

  await client.login(config.token).catch(() => {
    throw new Error('Discord login failed. Check the bot token and Message Content intent.')
  })
}

await run().catch(error => {
  console.error(error instanceof Error ? error.message : 'Prism Music startup failed.')
  client.destroy()
  process.exitCode = 1
})

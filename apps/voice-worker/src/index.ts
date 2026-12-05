import { randomUUID } from 'node:crypto'
import { log } from './log.js'
import { Client, Events, GatewayIntentBits, PermissionFlagsBits, ChannelType, type Message, type VoiceChannel } from 'discord.js'
import { Connectors, Shoukaku, type Player } from 'shoukaku'
import { readCatalog, type Track as CatalogTrack } from './catalog.js'
import { parseCommand, readWorkerConfig, type Command } from './commands.js'
import { assertLavalinkVersion, closeLavalink, resolveTrack, trackHasRequest } from './lavalink.js'
import { MusicQueue } from './queue.js'
import { startShardReporter } from './shard-status.js'

type Session = {
  channelId: string
  player: Player
  queue: MusicQueue
  disconnectTimer: NodeJS.Timeout | null
}

const client = new Client({ intents: [
  GatewayIntentBits.Guilds, GatewayIntentBits.GuildVoiceStates, GatewayIntentBits.GuildMessages, GatewayIntentBits.MessageContent,
] })

async function run() {
  const config = readWorkerConfig(process.env)
  const catalog = config.catalogPath ? await readCatalog(config.catalogPath) : new Map<string, CatalogTrack>()
  await assertLavalinkVersion(config.origin, config.password)

  const nodeOption = { name: 'prism', url: config.origin.host, auth: config.password, secure: config.origin.protocol === 'https:' }
  const lavalink = new Shoukaku(new Connectors.DiscordJS(client), [nodeOption], {
    resume: true, resumeTimeout: 60, resumeByLibrary: false, reconnectTries: 10, reconnectInterval: 5,
    restTimeout: 10, voiceConnectionTimeout: 12, moveOnDisconnect: false,
  })
  const sessions = new Map<string, Session>()
  const operations = new Map<string, Promise<void>>()
  const busyGuilds = new Set<string>()
  const lastCommand = new Map<string, number>()
  let nodeVersionVerified = false
  let nodeConnection = 0
  let reconnectTimer: NodeJS.Timeout | null = null
  let shuttingDown = false
  const usage = `**Prism Bot** · \`${config.prefix} help\`, \`${config.prefix} ping\`, \`${config.prefix} list\`, \`${config.prefix} play <song>\`, \`${config.prefix} queue\`, \`${config.prefix} remove <number>\`, \`${config.prefix} shuffle\`, \`${config.prefix} clear\`, \`${config.prefix} pause\`, \`${config.prefix} resume\`, \`${config.prefix} skip\`, \`${config.prefix} stop\``

  function serialize(guildId: string, operation: () => Promise<void>) {
    const result = (operations.get(guildId) ?? Promise.resolve()).then(operation)
    const completion = result.catch(() => {})
    operations.set(guildId, completion)
    void completion.then(() => {
      if (operations.get(guildId) === completion) operations.delete(guildId)
    })
    return result
  }

  async function disconnect(guildId: string, expected?: Session) {
    const session = sessions.get(guildId)
    if (!session || (expected && expected !== session)) return
    sessions.delete(guildId)
    if (session.disconnectTimer) clearTimeout(session.disconnectTimer)
    await lavalink.leaveVoiceChannel(guildId)
  }

  async function playNext(guildId: string, session: Session, stopWhenEmpty = false) {
    if (sessions.get(guildId) !== session) return
    if (session.disconnectTimer) clearTimeout(session.disconnectTimer)
    session.disconnectTimer = null

    const request = session.queue.next()
    if (!request) {
      if (stopWhenEmpty) {
        try {
          await session.player.stopTrack()
        } catch (error) {
          await disconnect(guildId, session)
          throw error
        }
      }
      session.disconnectTimer = setTimeout(() => {
        void serialize(guildId, async () => {
          if (!session.queue.current) await disconnect(guildId, session)
        }).catch(() => log.error('Prism could not close an idle Lavalink player.'))
      }, 30_000)
      session.disconnectTimer.unref()
      return
    }

    try {
      await session.player.playTrack({
        track: { encoded: request.track.encoded, userData: { prismRequestId: request.id } },
        paused: false,
      })
    } catch (error) {
      // An uncertain REST result must not leave a phantom current track or start another one.
      await disconnect(guildId, session)
      throw error
    }
  }

  function onTrackFinished(guildId: string, session: Session, track: object, stopWhenEmpty = false) {
    void serialize(guildId, async () => {
      const current = session.queue.current
      if (sessions.get(guildId) === session && current && trackHasRequest(track, current.id)) {
        await playNext(guildId, session, stopWhenEmpty)
      }
    }).catch(() => log.error('Prism could not advance a Lavalink queue.'))
  }

  async function connect(channel: VoiceChannel) {
    const { guild } = channel
    let player: Player
    try {
      player = await lavalink.joinVoiceChannel({ guildId: guild.id, channelId: channel.id, shardId: guild.shardId, deaf: true })
    } catch {
      return null
    }

    const session: Session = { channelId: channel.id, player, queue: new MusicQueue(), disconnectTimer: null }
    sessions.set(guild.id, session)
    player.on('end', ({ reason, track }) => {
      if (reason === 'finished' || reason === 'loadFailed') onTrackFinished(guild.id, session, track)
    })
    player.on('stuck', ({ track }) => onTrackFinished(guild.id, session, track, true))
    player.on('closed', ({ code }) => {
      log.info('Prism Discord voice closed (code %s).', code)
      void serialize(guild.id, () => disconnect(guild.id, session)).catch(() => {})
    })
    return session
  }

  async function handle(message: Message<true>, command: Command) {
    const send = (content: string) => message.reply({ content, allowedMentions: { parse: [], repliedUser: false } })
    if (command.type === 'ping') {
      await send('Pong! Prism is online and responding.')
      return
    }
    if (command.type === 'help' || command.type === 'invalid') {
      await send(usage)
      return
    }
    if (command.type === 'list') {
      const ids = [...catalog.keys()].slice(0, 25).map(id => `\`${id}\``).join(', ')
      const extra = catalog.size - 25
      await send(catalog.size
        ? `**Prism Music catalog**\n${ids}${extra > 0 ? `\nAnd ${extra} additional tracks.` : ''}\n${usage}`
        : `Use \`${config.prefix} play <track name>\` to search SoundCloud.`)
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
      const node = nodeVersionVerified ? lavalink.getIdealNode() : undefined
      if (!node) {
        await send('The music server is reconnecting. Try again shortly.')
        return
      }
      const track = await resolveTrack(node, command.query, catalog.get(command.query))
      if (!track) {
        await send('No playable track found. Try a different title or use a catalog ID.')
        return
      }
      if (!session) {
        const botMember = message.guild.members.me ?? await message.guild.members.fetchMe()
        if (!channel.permissionsFor(botMember)?.has([PermissionFlagsBits.ViewChannel, PermissionFlagsBits.Connect, PermissionFlagsBits.Speak])) {
          await send('Prism needs View Channel, Connect, and Speak permissions for that voice channel.')
          return
        }
        if (member.voice.channelId !== channel.id) {
          await send('You changed voice channels. Request the track again from your current channel.')
          return
        }
        session = await connect(channel) ?? undefined
        if (!session) {
          await send('Could not connect to Discord voice. Check the bot permissions and try again.')
          return
        }
      }
      if (member.voice.channelId !== channel.id) {
        if (!session.queue.current) await disconnect(guildId, session)
        await send('You changed voice channels. Request the track again from your current channel.')
        return
      }
      if (!session.queue.add({ id: randomUUID(), track, requestedBy: member.id })) {
        await send('The music queue is full. Try again after a few tracks play.')
        return
      }
      const alreadyPlaying = session.queue.current !== null
      if (!alreadyPlaying) await playNext(guildId, session)
      await send(`${alreadyPlaying ? 'Added to queue' : 'Now playing'}: ${track.title}`)
      return
    }

    if (!session?.queue.current) {
      if (session && command.type === 'stop' && member.permissions.has(PermissionFlagsBits.ManageGuild)) await disconnect(guildId)
      await send('There is no track playing.')
      return
    }
    if (command.type === 'queue') {
      const waiting = session.queue.waiting.slice(0, 10).map(({ track }, i) => `${i + 1}. ${track.title}`).join('\n')
      await send(`**Now playing**\n${session.queue.current.track.title}\n\n**Up next**\n${waiting || 'No tracks queued.'}`)
      return
    }
    if (command.type === 'remove') {
      const target = session.queue.waiting[command.position - 1]
      if (!target) {
        await send(`There is no queued track at position ${command.position}.`)
        return
      }
      if (target.requestedBy !== member.id && !member.permissions.has(PermissionFlagsBits.ManageGuild)) {
        await send('You can remove your own requests. A server manager can remove any request.')
        return
      }
      const removed = session.queue.remove(command.position)
      await send(removed ? `Removed from queue: ${removed.track.title}` : 'That queue position is no longer available.')
      return
    }
    if (command.type === 'shuffle' || command.type === 'clear') {
      if (!member.permissions.has(PermissionFlagsBits.ManageGuild)) {
        await send('Only a server manager can shuffle or clear the shared queue.')
        return
      }
      if (command.type === 'shuffle') {
        const count = session.queue.shuffle()
        await send(count > 1 ? `Shuffled ${count} queued tracks.` : 'Add at least two tracks before shuffling.')
      } else {
        const count = session.queue.clear()
        await send(count ? `Cleared ${count} queued tracks. The current track will continue playing.` : 'The queue is already empty.')
      }
      return
    }
    if (member.id !== session.queue.current.requestedBy && !member.permissions.has(PermissionFlagsBits.ManageGuild)) {
      await send('Only the current requester or a server manager can control playback.')
      return
    }
    if (command.type === 'stop') {
      await disconnect(guildId, session)
      await send('Stopped playback and cleared the queue.')
      return
    }
    if (!nodeVersionVerified) {
      await send('The music server is reconnecting. Try again shortly.')
      return
    }
    if (command.type === 'skip') {
      await playNext(guildId, session, true)
      await send(session.queue.current ? `Skipped. Now playing: ${session.queue.current.track.title}` : 'Skipped. The queue is empty.')
    } else {
      await session.player.setPaused(command.type === 'pause')
      await send(command.type === 'pause' ? 'Paused playback.' : 'Resumed playback.')
    }
  }

  lavalink.on('close', () => {
    nodeVersionVerified = false
    nodeConnection++
  })
  lavalink.on('ready', (_, resumed) => {
    const connection = ++nodeConnection
    void (async () => {
      await assertLavalinkVersion(config.origin, config.password)
      if (connection !== nodeConnection || shuttingDown) return
      if (!resumed) {
        await Promise.allSettled([...sessions.keys()].map(guildId => serialize(guildId, () => disconnect(guildId))))
      }
      if (connection === nodeConnection) nodeVersionVerified = true
    })().catch(() => log.error('The Lavalink node version could not be verified.'))
  })
  lavalink.on('error', name => {
    log.error('A Lavalink connection or request failed.')
    if (shuttingDown || reconnectTimer || lavalink.nodes.has(name)) return
    reconnectTimer = setTimeout(() => {
      reconnectTimer = null
      if (!shuttingDown && !lavalink.nodes.has(name)) lavalink.addNode(nodeOption)
    }, 15_000)
  })

  client.on(Events.MessageCreate, message => {
    if (shuttingDown || !message.inGuild() || message.author.bot || message.webhookId || !config.guildIds.has(message.guildId)) return
    const command = parseCommand(message.content, config.prefix)
    if (!command) return

    const key = message.guildId
    const now = Date.now()
    if (busyGuilds.has(key) || now - (lastCommand.get(key) ?? 0) < 600) return
    busyGuilds.add(key)
    lastCommand.set(key, now)
    void serialize(key, () => handle(message, command)).catch(() => {
      log.error('A Prism music command failed.')
      void message.reply({ content: 'Could not complete the music command.', allowedMentions: { parse: [], repliedUser: false } }).catch(() => {})
    }).finally(() => busyGuilds.delete(key))
  })

  client.on(Events.VoiceStateUpdate, (_, state) => {
    if (state.id !== client.user?.id) return
    const session = sessions.get(state.guild.id)
    if (session && state.channelId !== session.channelId) {
      void serialize(state.guild.id, () => disconnect(state.guild.id, session)).catch(() => {})
    }
  })
  client.once(Events.ClientReady, () => log.info('Prism Music connected to the Discord Gateway.'))
  client.on(Events.Error, () => log.error('Discord Gateway connection error.'))

  const stopShardReporter = startShardReporter(client, () => nodeVersionVerified ? 'ready' : 'connecting')

  function stop() {
    if (shuttingDown) return
    shuttingDown = true
    stopShardReporter()
    if (reconnectTimer) clearTimeout(reconnectTimer)
    const activeGuilds = new Set([...sessions.keys(), ...operations.keys()])
    void Promise.allSettled([...activeGuilds].map(guildId => serialize(guildId, () => disconnect(guildId)))).finally(() => {
      closeLavalink(lavalink)
      client.destroy()
    })
  }

  process.once('SIGINT', stop)
  process.once('SIGTERM', stop)

  await client.login(config.token).catch(() => {
    stopShardReporter()
    throw new Error('Discord login failed. Check the bot token and Message Content intent.')
  })
}

await run().catch(error => {
  log.error(error instanceof Error ? error.message : 'Prism Music startup failed.')
  client.destroy()
  process.exitCode = 1
})

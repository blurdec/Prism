import { randomUUID } from 'node:crypto'
import { log } from './log.js'
import { Client, Events, GatewayIntentBits, PermissionFlagsBits, ChannelType, type Guild, type GuildMember, type Message, type VoiceChannel } from 'discord.js'
import postgres from 'postgres'
import { Connectors, Shoukaku, type Player } from 'shoukaku'
import { readCatalog, type Track as CatalogTrack } from './catalog.js'
import { parseCommand, readMusicQueueUrl, readWorkerConfig, type Command } from './commands.js'
import { databaseTls } from './database-tls.js'
import { text, type CopyKey, type Locale } from './music-copy.js'
import { sqlMusicQueueStore, startMusicQueue, type QueuedRequest, type Reply } from './music-queue.js'
import { assertLavalinkVersion, closeLavalink, resolveTrack, trackHasRequest } from './lavalink.js'
import { MusicQueue } from './queue.js'
import { startShardReporter } from './shard-status.js'

type PlaybackCommand = Exclude<Command, { type: 'help' | 'ping' | 'list' | 'invalid' }>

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
  const queueUrl = readMusicQueueUrl(process.env)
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

  function serialize<T>(guildId: string, operation: () => Promise<T>): Promise<T> {
    const result = (operations.get(guildId) ?? Promise.resolve()).then(operation)
    const completion = result.then(() => {}, () => {})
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

  // Shared by !prism (English) and /music (the member's language). Returns the reply instead of sending it.
  async function handle(guild: Guild, member: GuildMember | null, command: PlaybackCommand, locale: Locale): Promise<Reply> {
    const say = (key: CopyKey, values?: Record<string, string | number>, playing = false): Reply => ({ text: text(locale, key, values), playing })
    const channel = member?.voice.channel
    if (!member || channel?.type !== ChannelType.GuildVoice) return say('joinVoice')
    const guildId = guild.id
    let session = sessions.get(guildId)
    if (session && channel.id !== session.channelId) return say('otherChannel')
    if (command.type === 'play') {
      const node = nodeVersionVerified ? lavalink.getIdealNode() : undefined
      if (!node) return say('reconnecting')
      const track = await resolveTrack(node, command.query, catalog.get(command.query))
      if (!track) return say('notFound')
      if (!session) {
        const botMember = guild.members.me ?? await guild.members.fetchMe()
        if (!channel.permissionsFor(botMember)?.has([PermissionFlagsBits.ViewChannel, PermissionFlagsBits.Connect, PermissionFlagsBits.Speak])) {
          return say('needPermissions')
        }
        if (member.voice.channelId !== channel.id) return say('moved')
        session = await connect(channel) ?? undefined
        if (!session) return say('connectFailed')
      }
      if (member.voice.channelId !== channel.id) {
        if (!session.queue.current) await disconnect(guildId, session)
        return say('moved')
      }
      if (!session.queue.add({ id: randomUUID(), track, requestedBy: member.id })) return say('queueFull', {}, true)
      const alreadyPlaying = session.queue.current !== null
      if (!alreadyPlaying) await playNext(guildId, session)
      return say(alreadyPlaying ? 'added' : 'nowPlaying', { title: track.title }, true)
    }

    if (!session?.queue.current) {
      if (session && command.type === 'stop' && member.permissions.has(PermissionFlagsBits.ManageGuild)) await disconnect(guildId)
      return say('nothingPlaying')
    }
    if (command.type === 'queue') {
      const waiting = session.queue.waiting.slice(0, 10).map(({ track }, i) => `${i + 1}. ${track.title}`).join('\n')
      return say('queueView', {
        paused: session.player.paused ? text(locale, 'pausedTag') : '', title: session.queue.current.track.title, waiting: waiting || text(locale, 'emptyQueue'),
      }, true)
    }
    if (command.type === 'remove') {
      const target = session.queue.waiting[command.position - 1]
      if (!target) return say('noPosition', { position: command.position }, true)
      if (target.requestedBy !== member.id && !member.permissions.has(PermissionFlagsBits.ManageGuild)) return say('removeOwn', {}, true)
      const removed = session.queue.remove(command.position)
      return removed ? say('removed', { title: removed.track.title }, true) : say('positionGone', {}, true)
    }
    if (command.type === 'shuffle' || command.type === 'clear') {
      if (!member.permissions.has(PermissionFlagsBits.ManageGuild)) return say('managerOnly', {}, true)
      if (command.type === 'shuffle') {
        const count = session.queue.shuffle()
        return count > 1 ? say('shuffled', { count }, true) : say('needTwo', {}, true)
      }
      const count = session.queue.clear()
      return count ? say('cleared', { count }, true) : say('alreadyEmpty', {}, true)
    }
    if (member.id !== session.queue.current.requestedBy && !member.permissions.has(PermissionFlagsBits.ManageGuild)) return say('controlOnly', {}, true)
    if (command.type === 'stop') {
      await disconnect(guildId, session)
      return say('stopped')
    }
    if (!nodeVersionVerified) return say('reconnecting', {}, true)
    if (command.type === 'skip') {
      await playNext(guildId, session, true)
      return session.queue.current ? say('skipped', { title: session.queue.current.track.title }, true) : say('skippedEmpty')
    }
    await session.player.setPaused(command.type === 'pause')
    return say(command.type === 'pause' ? 'paused' : 'resumed', {}, true)
  }

  async function handleMessage(message: Message<true>, command: Command) {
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
    const reply = await handle(message.guild, message.member, command, 'en')
    await send(reply.text)
  }

  async function handleQueued(request: QueuedRequest): Promise<Reply> {
    const guild = client.guilds.cache.get(request.guildId)
    const member = guild ? await guild.members.fetch(request.userId).catch(() => null) : null
    if (!guild || !member) return { text: text(request.locale, 'notInServer'), playing: false }
    const command = request.command
    if (command.type === 'help' || command.type === 'ping' || command.type === 'list' || command.type === 'invalid') {
      return { text: text(request.locale, 'failed'), playing: false }
    }
    return serialize(request.guildId, () => handle(guild, member, command, request.locale))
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
    void serialize(key, () => handleMessage(message, command)).catch(() => {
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

  // /music: requests the website queued for this worker's servers. Off (with one log line) without a database URL.
  const queueSql = queueUrl ? postgres(queueUrl, {
    prepare: false, fetch_types: false, max: 2, idle_timeout: 30, connect_timeout: 5, ssl: databaseTls(new URL(queueUrl).hostname),
  }) : null
  const musicQueue = queueSql ? startMusicQueue({
    store: sqlMusicQueueStore(queueSql),
    guildIds: [...config.guildIds],
    run: request => shuttingDown || !client.isReady() ? Promise.resolve({ text: text(request.locale, 'reconnecting'), playing: false }) : handleQueued(request),
    failed: locale => text(locale, 'failed'),
    onError: stage => log.error('The /music request queue failed (%s).', stage),
  }) : null
  if (!musicQueue) log.info('PRISM_MUSIC_DATABASE_URL is not set, so /music is off. !prism commands still work.')

  function stop() {
    if (shuttingDown) return
    shuttingDown = true
    stopShardReporter()
    musicQueue?.stop()
    void queueSql?.end({ timeout: 5 }).catch(() => {})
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
    musicQueue?.stop()
    void queueSql?.end({ timeout: 5 }).catch(() => {})
    throw new Error('Discord login failed. Check the bot token and Message Content intent.')
  })
}

await run().catch(error => {
  log.error(error instanceof Error ? error.message : 'Prism Music startup failed.')
  client.destroy()
  process.exitCode = 1
})

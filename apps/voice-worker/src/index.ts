import { randomUUID } from 'node:crypto'
import { log } from './log.js'
import { ActionRowBuilder, ButtonBuilder, ButtonStyle, Client, ComponentType, Events, GatewayIntentBits, MessageFlags, PermissionFlagsBits, ChannelType, type Guild, type GuildMember, type Message, type VoiceChannel } from 'discord.js'
import postgres from 'postgres'
import { Moodenglink, type Player } from 'moodenglink'
import { readCatalog, type Track as CatalogTrack } from './catalog.js'
import { parseCommand, readMusicQueueUrl, readWorkerConfig, type Command } from './commands.js'
import { databaseTls } from './database-tls.js'
import { text, type CopyKey, type Locale } from './music-copy.js'
import { sqlMusicQueueStore, startMusicQueue, type QueuedRequest, type Reply } from './music-queue.js'
import { assertLavalinkVersion, closeLavalink, playerTrack, resolveTrack, trackHasRequest } from './lavalink.js'
import { MusicQueue, type Request as TrackRequest } from './queue.js'
import { musicPanel, musicQueueEmbed, musicRequestEmbed, setupPanelCaption, setupPanelMarker, setupPanelMessageId } from './music-embed.js'
import { musicIcons, playbackRows, volumeSteps } from './music-panel-controls.js'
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
  const panelIcons = musicIcons(process.env.PRISM_MUSIC_ICON_IDS)
  const catalog = config.catalogPath ? await readCatalog(config.catalogPath) : new Map<string, CatalogTrack>()
  await assertLavalinkVersion(config.origin, config.password)

  const secure = config.origin.protocol === 'https:'
  const nodeOption = {
    identifier: 'prism', host: config.origin.hostname, port: Number(config.origin.port || (secure ? 443 : 80)), password: config.password, secure,
    retryAmount: 10, retryDelay: 5_000, requestTimeout: 10_000, resumeTimeout: 60,
  }
  // Prism keeps its own queue and decides every next track, so the client's own queue, autoplay, node moves,
  // voice retries and clean-up policies stay off: a closed voice connection or a kick ends the session here.
  const lavalink = new Moodenglink({
    nodes: [nodeOption], clientName: 'PrismMusic',
    send: (guildId, payload) => { client.guilds.cache.get(guildId)?.shard.send(payload) },
    autoPlay: false, autoMove: false, autoResume: false, voiceReconnectTries: 0,
    playerBehavior: { autoSkipOnError: false, destroyOnVoiceDisconnect: false, destroyOnQueueEnd: false },
  })
  const voiceWaiters = new Map<string, () => void>()
  let lastReadyResumed = false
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

  const panelTimers = new Map<string, NodeJS.Timeout>()
  const panelRevisions = new Map<string, string>()
  const dirtyPanels = new Set<string>()

  function findSetupRoom(guildId: string) {
    const guild = client.guilds.cache.get(guildId)
    const rooms = guild?.channels.cache.filter(channel => channel.type === ChannelType.GuildText
      && channel.name === 'prism-music' && channel.parent?.name === 'Prism Music' && setupPanelMessageId(channel.topic))
    if (rooms?.size !== 1) return null
    const room = rooms.first()
    return room?.type === ChannelType.GuildText ? room : null
  }

  function refreshSetupPanel(guildId: string) {
    if (shuttingDown) return
    if (panelTimers.has(guildId)) {
      dirtyPanels.add(guildId)
      return
    }
    const timer = setTimeout(() => {
      dirtyPanels.delete(guildId)
      void (async () => {
        const channel = findSetupRoom(guildId)
        if (!channel) return
        const id = setupPanelMessageId(channel.topic)
        if (!id) return
        const session = sessions.get(guildId)
        const request = session?.queue.current
        const track = request?.track ?? null
        const embed = musicQueueEmbed(track, session?.queue.waiting.map(request => request.track) ?? [],
          { paused: session?.player.paused ?? false, position: session?.player.position ?? 0 }, config.prefix)
        const voice = session ? channel.guild.channels.cache.get(session.channelId)
          : channel.guild.channels.cache.find(item => item.type === ChannelType.GuildVoice
            && item.name === 'Prism Music' && item.parentId === channel.parentId)
        const rows: ActionRowBuilder<ButtonBuilder>[] = []
        if (queueUrl && request && session) {
          embed.addFields({ name: 'Volume', value: `${session.player.volume}%` })
          rows.push(...playbackRows({ id: request.id, paused: session.player.paused, previous: session.queue.canGoBack,
            waiting: session.queue.waiting.length, volume: session.player.volume }, panelIcons))
        }
        if (voice) {
          rows.push(new ActionRowBuilder<ButtonBuilder>().addComponents(new ButtonBuilder().setStyle(ButtonStyle.Link)
            .setLabel('Open voice room').setURL(`https://discord.com/channels/${guildId}/${voice.id}`)))
        }
        if (!track) {
          embed.setTitle('What would you like to hear?')
          if (voice) embed.setDescription(`The queue is empty. Join <#${voice.id}> and request a song with \`${config.prefix} play <song title>\`.`)
        }
        const panel = musicPanel(embed, track ? (session?.player.paused ? 'Paused' : 'Now playing') : 'Ready to play', rows)
        const stamp = id + ':' + JSON.stringify(panel.toJSON())
        if (panelRevisions.get(guildId) === stamp) return
        const message = await channel.messages.fetch({ message: id, cache: false, force: true })
        const isSetupPanel = message.embeds.some(embed => embed.footer?.text === setupPanelMarker)
          || message.components.some(component => component.type === ComponentType.Container
            && component.components.some(item => item.type === ComponentType.TextDisplay && item.content === setupPanelCaption))
        if (message.author.id !== client.user?.id || !isSetupPanel) return
        await message.edit({ content: null, embeds: [], flags: MessageFlags.IsComponentsV2, components: [panel],
          allowedMentions: { parse: [], repliedUser: false } })
        panelRevisions.set(guildId, stamp)
      })().catch(() => log.warn('Prism could not refresh the Discord music panel.')).finally(() => {
        panelTimers.delete(guildId)
        if (dirtyPanels.delete(guildId)) refreshSetupPanel(guildId)
      })
    }, 1_000)
    timer.unref()
    panelTimers.set(guildId, timer)
  }

  async function disconnect(guildId: string, expected?: Session) {
    const session = sessions.get(guildId)
    if (!session || (expected && expected !== session)) return
    sessions.delete(guildId)
    if (session.disconnectTimer) clearTimeout(session.disconnectTimer)
    try {
      await session.player.destroy({ reason: 'manual' })
    } finally {
      refreshSetupPanel(guildId)
    }
  }

  async function playNext(guildId: string, session: Session, stopWhenEmpty = false) {
    if (sessions.get(guildId) !== session) return
    if (session.disconnectTimer) clearTimeout(session.disconnectTimer)
    session.disconnectTimer = null

    const request = session.queue.next()
    if (!request) {
      if (stopWhenEmpty) {
        try {
          await session.player.stop(false)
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
      refreshSetupPanel(guildId)
      return
    }

    await playTrack(guildId, session, request)
  }

  async function playTrack(guildId: string, session: Session, request: TrackRequest) {
    try {
      // If voice is still connecting, the client holds the track paused and starts it once Lavalink reports the connection.
      await session.player.play({ track: playerTrack(request.track, request.id) })
      refreshSetupPanel(guildId)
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

  // Resolves true once Discord has sent both voice packets for this guild (they reach Lavalink with the channel ID for DAVE).
  function voiceReady(player: Player) {
    const ready = () => !!player.voiceState.sessionId && !!player.voiceState.event?.endpoint && !!player.voiceState.event.token
    if (ready()) return Promise.resolve(true)
    return new Promise<boolean>(resolve => {
      const timer = setTimeout(() => { voiceWaiters.delete(player.guild); resolve(false) }, 12_000)
      voiceWaiters.set(player.guild, () => {
        if (!ready()) return
        clearTimeout(timer)
        voiceWaiters.delete(player.guild)
        resolve(true)
      })
    })
  }

  async function connect(channel: VoiceChannel) {
    const { guild } = channel
    let player: Player
    try {
      player = lavalink.create({ guild: guild.id, voiceChannel: channel.id, selfDeafen: true, selfMute: false })
      player.connect()
    } catch {
      return null
    }
    if (!await voiceReady(player)) {
      await player.destroy({ reason: 'manual' }).catch(() => {})
      return null
    }

    const session: Session = { channelId: channel.id, player, queue: new MusicQueue(), disconnectTimer: null }
    sessions.set(guild.id, session)
    return session
  }

  const sessionFor = (player: Player) => {
    const session = sessions.get(player.guild)
    return session?.player === player ? session : null
  }
  lavalink.on('trackEnd', (player, _track, payload) => {
    const session = sessionFor(player)
    if (session && (payload.reason === 'finished' || payload.reason === 'loadFailed')) onTrackFinished(player.guild, session, payload.track)
  })
  lavalink.on('trackStuck', (player, _track, payload) => {
    const session = sessionFor(player)
    if (session) onTrackFinished(player.guild, session, payload.track, true)
  })
  lavalink.on('socketClosed', (player, { code }) => {
    const session = sessionFor(player)
    if (!session) return
    log.info('Prism Discord voice closed (code %s).', code)
    void serialize(player.guild, () => disconnect(player.guild, session)).catch(() => {})
  })

  // Shared by !prism (English) and /music (the member's language). Returns the reply instead of sending it.
  // remote: a dashboard request. The member needs Manage Server instead of being in the voice channel, and controls
  // the session where Prism already plays; starting playback still joins the member's own voice channel.
  async function handle(guild: Guild, member: GuildMember | null, command: PlaybackCommand, locale: Locale, remote = false): Promise<Reply> {
    const say = (key: CopyKey, values?: Record<string, string | number>, playing = false): Reply => ({ text: text(locale, key, values), playing })
    const guildId = guild.id
    const existing = sessions.get(guildId)
    if (remote && !member?.permissions.has(PermissionFlagsBits.ManageGuild)) return say('dashboardManager', {}, !!existing?.queue.current)
    const channel = remote && existing ? guild.channels.cache.get(existing.channelId) : member?.voice.channel
    if (!member || channel?.type !== ChannelType.GuildVoice) return say(remote && command.type !== 'play' ? 'nothingPlaying' : 'joinVoice')
    const mustStay = !remote || !existing
    let session = existing
    if (session && channel.id !== session.channelId) return say('otherChannel')
    if (command.type === 'play') {
      const node = nodeVersionVerified && lavalink.nodes.get(nodeOption.identifier)?.connected ? lavalink.nodes.get(nodeOption.identifier) : undefined
      if (!node) return say('reconnecting')
      const track = await resolveTrack(node, command.query, catalog.get(command.query))
      if (!track) return say('notFound')
      if (!session) {
        const botMember = guild.members.me ?? await guild.members.fetchMe()
        if (!channel.permissionsFor(botMember)?.has([PermissionFlagsBits.ViewChannel, PermissionFlagsBits.Connect, PermissionFlagsBits.Speak])) {
          return say('needPermissions')
        }
        if (mustStay && member.voice.channelId !== channel.id) return say('moved')
        session = await connect(channel) ?? undefined
        if (!session) return say('connectFailed')
      }
      if (mustStay && member.voice.channelId !== channel.id) {
        if (!session.queue.current) await disconnect(guildId, session)
        return say('moved')
      }
      if (!session.queue.add({ id: randomUUID(), track, requestedBy: member.id })) return say('queueFull', {}, true)
      const alreadyPlaying = session.queue.current !== null
      if (!alreadyPlaying) await playNext(guildId, session)
      return { ...say(alreadyPlaying ? 'added' : 'nowPlaying', { title: track.title }, true),
        notice: { track, position: alreadyPlaying ? session.queue.waiting.length : 0 } }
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
    if (command.type === 'previous') {
      const prior = session.queue.previous()
      if (!prior) return say('noPrevious', {}, true)
      await playTrack(guildId, session, prior)
      return say('nowPlaying', { title: prior.track.title }, true)
    }
    if (command.type === 'volume') {
      const { lower, higher } = volumeSteps(session.player.volume)
      if (command.value === session.player.volume || (command.value !== lower && command.value !== higher)) return say('stalePanel', {}, true)
      await session.player.setVolume(command.value)
      return say('volumeSet', { volume: command.value }, true)
    }
    if (command.type === 'skip') {
      await playNext(guildId, session, true)
      return session.queue.current ? say('skipped', { title: session.queue.current.track.title }, true) : say('skippedEmpty')
    }
    await session.player.pause(command.type === 'pause')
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
    const bot = message.guild.members.me
    const embedAllowed = bot && message.channel.permissionsFor(bot)?.has(PermissionFlagsBits.EmbedLinks)
    const session = sessions.get(message.guildId)
    const embed = reply.notice ? musicRequestEmbed(reply.notice.track, reply.notice.position)
      : command.type === 'queue' && reply.playing && session ? musicQueueEmbed(session.queue.current?.track ?? null,
        session.queue.waiting.map(item => item.track), session.player, config.prefix)
        : null
    if (embed && embedAllowed) await message.reply({ embeds: [embed], allowedMentions: { parse: [], repliedUser: false } })
    else await send(reply.text)
  }

  // What the dashboard shows: titles only, no requester IDs. Kept short so the JSON fits the 2,000-character reply.
  function snapshot(guildId: string) {
    const session = sessions.get(guildId)
    const current = session?.queue.current
    return {
      current: current ? { title: current.track.title.slice(0, 100) } : null,
      paused: !!session?.player.paused, volume: session?.player.volume ?? null,
      waiting: session ? session.queue.waiting.slice(0, 10).map(item => item.track.title.slice(0, 80)) : [],
      waitingCount: session?.queue.waiting.length ?? 0,
    }
  }

  async function handleQueued(request: QueuedRequest): Promise<Reply> {
    const guild = client.guilds.cache.get(request.guildId)
    const member = guild ? await guild.members.fetch({ user: request.userId, force: !!request.panel }).catch(() => null) : null
    if (!guild || !member) return { text: text(request.locale, 'notInServer'), playing: false }
    const command = request.command
    if (command.type === 'help' || command.type === 'ping' || command.type === 'list' || command.type === 'invalid') {
      return { text: text(request.locale, 'failed'), playing: false }
    }
    if (request.remote) {
      // Dashboard requests get the reply plus a queue snapshot as JSON, which the Music page reads.
      const reply = await serialize(request.guildId, async () => {
        try {
          if (command.type !== 'playlist') return await handle(guild, member, command, request.locale, true)
          const tracks = await queueStore?.playlist(guild.id, command.playlistId).catch(() => null)
          if (!tracks?.length) return { text: text(request.locale, 'playlistMissing'), playing: !!sessions.get(guild.id)?.queue.current }
          let added = 0
          let last: Reply | null = null
          for (const query of tracks) {
            last = await handle(guild, member, { type: 'play', query }, request.locale, true)
            if (last.notice) added++
            else if (!last.playing && added === 0) return last
            if (sessions.get(guild.id)?.queue.waiting.length === 20) break
          }
          return { text: text(request.locale, 'playlistQueued', { added, total: tracks.length }), playing: !!last?.playing }
        } finally {
          refreshSetupPanel(guild.id)
        }
      })
      return { ...reply, text: JSON.stringify({ message: reply.text, ...snapshot(guild.id) }) }
    }
    if (command.type === 'playlist') return { text: text(request.locale, 'failed'), playing: false }
    return serialize(request.guildId, async () => {
      try {
        if (request.panel) {
          const room = findSetupRoom(guild.id)
          const session = sessions.get(guild.id)
          if (room?.id !== request.panel.channelId || setupPanelMessageId(room.topic) !== request.panel.messageId
            || !session || session.queue.current?.id !== request.panel.requestId
            || (command.type === 'pause' && session.player.paused) || (command.type === 'resume' && !session.player.paused)) {
            return { text: text(request.locale, 'stalePanel'), playing: !!session?.queue.current }
          }
        }
        return await handle(guild, member, command, request.locale)
      } finally {
        refreshSetupPanel(guild.id)
      }
    })
  }

  lavalink.on('nodeDisconnect', () => {
    nodeVersionVerified = false
    nodeConnection++
  })
  // READY says whether Lavalink kept the previous session (and its players); it arrives just before nodeConnect.
  lavalink.on('nodeRaw', payload => {
    if (typeof payload === 'object' && payload !== null && (payload as { op?: unknown }).op === 'ready') {
      lastReadyResumed = (payload as { resumed?: unknown }).resumed === true
    }
  })
  lavalink.on('nodeConnect', () => {
    const resumed = lastReadyResumed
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
  lavalink.on('nodeError', () => log.error('A Lavalink connection or request failed.'))
  // After its reconnect attempts run out the client removes the node; add it back after a pause, as before.
  lavalink.on('nodeDestroy', node => {
    nodeVersionVerified = false
    if (shuttingDown || reconnectTimer || lavalink.nodes.has(node.id)) return
    reconnectTimer = setTimeout(() => {
      reconnectTimer = null
      if (!shuttingDown && !lavalink.nodes.has(nodeOption.identifier)) lavalink.addNode(nodeOption)
    }, 15_000)
  })
  client.on(Events.Raw, (packet: { t?: string; d?: { guild_id?: unknown } }) => {
    if (packet.t !== 'VOICE_STATE_UPDATE' && packet.t !== 'VOICE_SERVER_UPDATE') return
    lavalink.updateVoiceState(packet as Parameters<Moodenglink['updateVoiceState']>[0])
    if (typeof packet.d?.guild_id === 'string') voiceWaiters.get(packet.d.guild_id)?.()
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
    }).finally(() => {
      busyGuilds.delete(key)
      if (!['help', 'invalid', 'ping', 'list', 'queue'].includes(command.type)) refreshSetupPanel(key)
    })
  })

  client.on(Events.VoiceStateUpdate, (_, state) => {
    if (state.id !== client.user?.id) return
    const session = sessions.get(state.guild.id)
    if (session && state.channelId !== session.channelId) {
      void serialize(state.guild.id, () => disconnect(state.guild.id, session)).catch(() => {})
    }
  })
  client.once(Events.ClientReady, readyClient => {
    lavalink.init(readyClient.user.id)
    log.info('Prism Music connected to the Discord Gateway.')
    for (const guildId of config.guildIds) refreshSetupPanel(guildId)
  })
  client.on(Events.Error, () => log.error('Discord Gateway connection error.'))

  const stopShardReporter = startShardReporter(client, () => nodeVersionVerified ? 'ready' : 'connecting')

  // /music: requests the website queued for this worker's servers. Off (with one log line) without a database URL.
  const queueSql = queueUrl ? postgres(queueUrl, {
    prepare: false, fetch_types: false, max: 2, idle_timeout: 30, connect_timeout: 5, ssl: databaseTls(new URL(queueUrl).hostname),
  }) : null
  const queueStore = queueSql ? sqlMusicQueueStore(queueSql) : null
  const musicQueue = queueStore ? startMusicQueue({
    store: queueStore,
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
    for (const timer of panelTimers.values()) clearTimeout(timer)
    panelTimers.clear()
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

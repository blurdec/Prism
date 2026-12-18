import { randomUUID } from 'node:crypto'
import { log } from './log.js'
import { ActionRowBuilder, ButtonBuilder, ButtonStyle, Client, ComponentType, Events, GatewayIntentBits, MessageFlags, PermissionFlagsBits, ChannelType, type Guild, type GuildMember, type VoiceChannel } from 'discord.js'
import { recoverablePool } from './recovery.js'
import postgres from 'postgres'
import { Moodenglink, type Player } from 'moodenglink'
import { readCatalog, type Track as CatalogTrack } from './catalog.js'
import { readMusicQueueUrl, readWorkerConfig, type Command } from './commands.js'
import { databaseTls } from './database-tls.js'
import { text, type CopyKey, type Locale } from './music-copy.js'
import { createQueueHealth, dashboardReply, sqlMusicQueueStore, startMusicQueue, withCard, type QueuedRequest, type Reply } from './music-queue.js'
import { assertLavalinkVersion, closeLavalink, playerTrack, resolveTrack, shortMusicLink, soundcloudAlternative, trackHasRequest } from './lavalink.js'
import { MusicQueue, type Request as TrackRequest } from './queue.js'
import { requestButtonId, requestCard, roomPanel, setupPanelCaption, setupPanelMarker, setupPanelMessageId } from './music-embed.js'
import { musicIcons, playbackRows, volumeSteps } from './music-panel-controls.js'
import { startShardReporter } from './shard-status.js'
import { createSourceHealth, isHiddenFromBot } from './source-health.js'
import { languageName, speechText, ttsUrl, type TtsLanguage } from './tts.js'
import { createClipStore, readCloudTts, startClipServer, synthesize } from './tts-cloud.js'
import { countActivity, focusLine, type FocusPlan } from './activity.js'
import { EmbedBuilder, type TextBasedChannel } from 'discord.js'

type PlaybackCommand = Exclude<Command, { type: 'help' | 'ping' | 'list' | 'invalid' }>

type Session = {
  channelId: string
  player: Player
  queue: MusicQueue
  disconnectTimer: NodeJS.Timeout | null
  // Set while Prism reads the chat aloud (/tts join) instead of playing music; one voice connection does either.
  tts: Tts | null
  // A focus timer (/focus start): Prism speaks each step through the TTS player and does not read the chat.
  focus: Focus | null
}
type Tts = { textChannelId: string; lang: TtsLanguage; lines: string[]; speaking: string | null; lastSpeakerId: string | null; readChat: boolean }
type Focus = { plan: FocusPlan; textChannelId: string; locale: Locale; round: number; phase: 'focus' | 'break'; startedAt: number; endsAt: number
  timer: NodeJS.Timeout | null; messageId: string | null; total: number }

// Slash commands go to the website, which queues them here. Messages are read only in the music room from /setup
// (a typed song name plays it) and, for TTS, in the channel that /tts join chose; this needs Message Content.
const client = new Client({
  intents: [GatewayIntentBits.Guilds, GatewayIntentBits.GuildVoiceStates, GatewayIntentBits.GuildMessages, GatewayIntentBits.MessageContent],
  // Discord bans an IP after 10,000 rejected requests in 10 minutes; say so loudly long before that.
  rest: { invalidRequestWarningInterval: 500 },
})
client.rest.on('invalidRequestWarning', ({ count }) => log.warn('Discord rejected %s requests in the last 10 minutes. Check permissions before Discord blocks this IP.', count))

async function run() {
  const config = readWorkerConfig(process.env)
  const cloudTts = readCloudTts(process.env)
  const clips = createClipStore()
  const clipServer = cloudTts ? startClipServer(clips, cloudTts.port) : null
  // Lines spoken this hour by each voice, for the dashboard: a licensed voice that keeps failing shows up there.
  const ttsCounts = { cloud: 0, fallback: 0, since: Date.now() }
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
  let nodeVersionVerified = false
  let nodeConnection = 0
  let reconnectTimer: NodeJS.Timeout | null = null
  let shuttingDown = false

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
        const request = session?.queue.current ?? null
        const voice = session ? channel.guild.channels.cache.get(session.channelId)
          : channel.guild.channels.cache.find(item => item.type === ChannelType.GuildVoice
            && item.name === 'Prism Music' && item.parentId === channel.parentId)
        const rows: ActionRowBuilder<ButtonBuilder>[] = []
        if (request && session) {
          rows.push(...playbackRows({ id: request.id, paused: session.player.paused, previous: session.queue.canGoBack,
            waiting: session.queue.waiting.length, volume: session.player.volume, loop: session.queue.loop }, panelIcons))
        }
        const actions = new ActionRowBuilder<ButtonBuilder>().addComponents(
          new ButtonBuilder().setStyle(ButtonStyle.Primary).setLabel('ขอเพลง · Request a song').setCustomId(requestButtonId))
        if (voice) {
          actions.addComponents(new ButtonBuilder().setStyle(ButtonStyle.Link)
            .setLabel('เข้าห้องเสียง · Voice room').setURL(`https://discord.com/channels/${guildId}/${voice.id}`))
        }
        rows.push(actions)
        const panel = roomPanel({
          current: request && { track: request.track, requestedBy: request.requestedBy },
          waiting: session?.queue.waiting.map(item => item.track) ?? [], paused: session?.player.paused ?? false,
          voiceId: voice?.id ?? null, rows,
        })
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

  // The voice channel status ("🎵 Song — Artist") while music plays. Best effort: a server where Discord refuses
  // (no Set Voice Channel Status permission) is skipped for an hour so Prism doesn't repeat rejected requests.
  const voiceStatus = new Map<string, string | null>()
  const voiceStatusRefused = new Map<string, number>()
  function setVoiceStatus(guildId: string, channelId: string, status: string | null) {
    const key = guildId + ':' + channelId
    if (voiceStatus.get(key) === status || (voiceStatusRefused.get(guildId) ?? 0) > Date.now()) return
    voiceStatus.set(key, status)
    if (status === null) voiceStatus.delete(key)
    void client.rest.put(`/channels/${channelId}/voice-status`, { body: { status: status ? status.slice(0, 500) : null } }).catch((error: { status?: number }) => {
      voiceStatus.delete(key)
      if (error?.status === 403 || error?.status === 404) voiceStatusRefused.set(guildId, Date.now() + 3_600_000)
    })
  }
  const songStatus = (track: { title: string; artist?: string }) => `🎵 ${track.title}${track.artist ? ' — ' + track.artist : ''}`

  async function disconnect(guildId: string, expected?: Session) {
    const session = sessions.get(guildId)
    if (!session || (expected && expected !== session)) return
    sessions.delete(guildId)
    setVoiceStatus(guildId, session.channelId, null)
    if (session.disconnectTimer) clearTimeout(session.disconnectTimer)
    if (session.focus?.timer) clearTimeout(session.focus.timer)
    try {
      await session.player.destroy({ reason: 'manual' })
    } finally {
      refreshSetupPanel(guildId)
    }
  }

  // skip: move on even when the song repeats (the Skip button, a stuck or unplayable track).
  async function playNext(guildId: string, session: Session, stopWhenEmpty = false, skip = stopWhenEmpty) {
    if (sessions.get(guildId) !== session) return
    if (session.disconnectTimer) clearTimeout(session.disconnectTimer)
    session.disconnectTimer = null

    const request = session.queue.next(skip)
    if (!request) {
      if (stopWhenEmpty) {
        try {
          await session.player.stop(false)
        } catch (error) {
          await disconnect(guildId, session)
          throw error
        }
      }
      setVoiceStatus(guildId, session.channelId, null)
      leaveWhenIdle(guildId, session, 30_000)
      refreshSetupPanel(guildId)
      return
    }

    await playTrack(guildId, session, request)
  }

  function leaveWhenIdle(guildId: string, session: Session, ms: number) {
    if (session.disconnectTimer) clearTimeout(session.disconnectTimer)
    session.disconnectTimer = setTimeout(() => {
      void serialize(guildId, async () => {
        if (!session.queue.current) await disconnect(guildId, session)
      }).catch(() => log.error('Prism could not close an idle Lavalink player.'))
    }, ms)
    session.disconnectTimer.unref()
  }

  async function playTrack(guildId: string, session: Session, request: TrackRequest) {
    try {
      // If voice is still connecting, the client holds the track paused and starts it once Lavalink reports the connection.
      await session.player.play({ track: playerTrack(request.track, request.id) })
      setVoiceStatus(guildId, session.channelId, songStatus(request.track))
      refreshSetupPanel(guildId)
    } catch (error) {
      // An uncertain REST result must not leave a phantom current track or start another one.
      await disconnect(guildId, session)
      throw error
    }
  }

  function onTrackFinished(guildId: string, session: Session, track: object, stopWhenEmpty = false, skip = stopWhenEmpty) {
    void serialize(guildId, async () => {
      const current = session.queue.current
      if (sessions.get(guildId) === session && current && trackHasRequest(track, current.id)) {
        await playNext(guildId, session, stopWhenEmpty, skip)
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

    const session: Session = { channelId: channel.id, player, queue: new MusicQueue(), disconnectTimer: null, tts: null, focus: null }
    sessions.set(guild.id, session)
    return session
  }

  const sessionFor = (player: Player) => {
    const session = sessions.get(player.guild)
    return session?.player === player ? session : null
  }
  const sourceHealth = createSourceHealth()
  const sourceOfPayload = (payload: { track?: { info?: { sourceName?: unknown } } }) => payload.track?.info?.sourceName
  lavalink.on('trackStart', (player, _track, payload) => {
    if (!sessionFor(player)?.tts) sourceHealth.record(sourceOfPayload(payload as never), true)
  })
  lavalink.on('trackError', (player, _track, payload) => {
    if (sessionFor(player)?.tts) return
    sourceHealth.record(sourceOfPayload(payload as never), false)
    const reason = (payload as { exception?: { message?: unknown; cause?: unknown } }).exception
    log.warn('Lavalink could not play a %s track: %s', String(sourceOfPayload(payload as never) ?? 'unknown'),
      String(reason?.message ?? reason?.cause ?? 'no reason given').slice(0, 300))
  })
  // A song the node found but could not stream gets one more try from SoundCloud before Prism moves on.
  const retried = new Set<string>()
  function retryOrSkip(guildId: string, session: Session, track: object) {
    void serialize(guildId, async () => {
      const current = session.queue.current
      if (sessions.get(guildId) !== session || !current || !trackHasRequest(track, current.id)) return
      const node = lavalink.nodes.get(nodeOption.identifier)
      const alternative = !retried.has(current.id) && node?.connected ? await soundcloudAlternative(node, current.track) : null
      if (alternative && sessions.get(guildId) === session && session.queue.current === current) {
        if (retried.size > 500) retried.clear()
        retried.add(current.id)
        log.info('Prism is trying the song from SoundCloud instead.')
        current.track = alternative
        await playTrack(guildId, session, current)
        return
      }
      retried.delete(current.id)
      await playNext(guildId, session, false, true)
    }).catch(() => log.error('Prism could not advance a Lavalink queue.'))
  }
  lavalink.on('trackEnd', (player, _track, payload) => {
    if (payload.reason === 'loadFailed' && !sessionFor(player)?.tts) sourceHealth.record(sourceOfPayload(payload as never), false)
    const session = sessionFor(player)
    if (session?.tts) {
      onSpeechFinished(player.guild, session, payload.track)
      return
    }
    if (session && payload.reason === 'loadFailed') retryOrSkip(player.guild, session, payload.track)
    else if (session && payload.reason === 'finished') onTrackFinished(player.guild, session, payload.track)
  })
  lavalink.on('trackStuck', (player, _track, payload) => {
    const session = sessionFor(player)
    if (session?.tts) {
      onSpeechFinished(player.guild, session, payload.track)
      return
    }
    if (session) onTrackFinished(player.guild, session, payload.track, true)
  })
  lavalink.on('socketClosed', (player, { code }) => {
    const session = sessionFor(player)
    if (!session) return
    log.info('Prism Discord voice closed (code %s).', code)
    void serialize(player.guild, () => disconnect(player.guild, session)).catch(() => {})
  })

  // TTS: one line at a time, each a short Google voice clip played through Lavalink's HTTP source.
  async function speakNext(guildId: string, session: Session) {
    const tts = session.tts
    if (sessions.get(guildId) !== session || !tts || tts.speaking) return
    const line = tts.lines.shift()
    if (!line) return
    const node = nodeVersionVerified ? lavalink.nodes.get(nodeOption.identifier) : undefined
    const load = async (url: string) => {
      const result = node?.connected ? await node.rest.loadTracks(url).catch(() => undefined) : undefined
      const value = result?.loadType === 'track' ? (result.data as { encoded?: unknown })?.encoded : undefined
      return typeof value === 'string' && value ? value : undefined
    }
    if (Date.now() - ttsCounts.since > 3_600_000) Object.assign(ttsCounts, { cloud: 0, fallback: 0, since: Date.now() })
    // The licensed Cloud voice first when the owner set a key; the Translate voice otherwise or when it fails.
    const audio = cloudTts && node?.connected ? await synthesize(cloudTts.key, line, tts.lang) : null
    let encoded = audio ? await load(`${cloudTts!.baseUrl}/tts/${clips.put(audio)}.mp3`) : undefined
    if (encoded) ttsCounts.cloud++
    else {
      if (cloudTts) ttsCounts.fallback++
      encoded = await load(ttsUrl(line, tts.lang))
    }
    if (typeof encoded !== 'string' || !encoded) {
      log.warn('Prism could not load a TTS clip. Check that the Lavalink node has the HTTP source on.')
      return speakNext(guildId, session)
    }
    const id = randomUUID()
    tts.speaking = id
    try {
      await session.player.play({ track: playerTrack({ title: 'Prism TTS', encoded }, id) })
    } catch {
      tts.speaking = null
    }
  }

  function onSpeechFinished(guildId: string, session: Session, track: object) {
    void serialize(guildId, async () => {
      if (!session.tts?.speaking || !trackHasRequest(track, session.tts.speaking)) return
      session.tts.speaking = null
      await speakNext(guildId, session)
    }).catch(() => log.error('Prism could not continue TTS.'))
  }

  // Messages from members who are in Prism's voice channel, sent in the chosen text channel or the voice
  // channel's own chat. At most 10 lines wait; more are dropped so the voice never falls far behind the chat.
  function onTtsMessage(message: import('discord.js').Message<true>) {
    const session = sessions.get(message.guildId)
    const tts = session?.tts
    if (!session || !tts?.readChat || (message.channelId !== tts.textChannelId && message.channelId !== session.channelId)) return
    if (message.member?.voice.channelId !== session.channelId || tts.lines.length >= 10) return
    const line = speechText({
      content: message.cleanContent, attachments: message.attachments.size, lang: tts.lang,
      speaker: message.member.displayName, speakerId: message.author.id, previousSpeakerId: tts.lastSpeakerId,
    })
    if (!line) return
    tts.lastSpeakerId = message.author.id
    tts.lines.push(line)
    void serialize(message.guildId, () => speakNext(message.guildId, session)).catch(() => {})
  }

  // ---------- Focus room ----------
  const say = (guildId: string, session: Session, line: string) => {
    session.tts?.lines.push(line)
    void serialize(guildId, () => speakNext(guildId, session)).catch(() => {})
  }
  const listeners = (guild: Guild, session: Session) => {
    const room = guild.channels.cache.get(session.channelId)
    return room?.isVoiceBased() ? [...room.members.values()].filter(member => !member.user.bot).map(member => member.id) : []
  }
  // Focus minutes go to the members in the voice channel when a focus round ends (or is stopped part way).
  async function creditFocus(guild: Guild, session: Session, minutes: number) {
    const focus = session.focus
    if (!focus || minutes <= 0) return
    focus.total += minutes
    await queueSql.run(sql => countActivity(sql, guild.id, 'focus', listeners(guild, session), minutes)).catch(() => log.warn('Prism could not count focus minutes.'))
  }

  async function showFocus(guild: Guild, session: Session, done = false) {
    const focus = session.focus
    const channel = focus ? guild.channels.cache.get(focus.textChannelId) : null
    if (!focus || !channel?.isTextBased()) return
    const th = focus.locale === 'th'
    const end = Math.floor(focus.endsAt / 1000)
    const embed = new EmbedBuilder().setColor(0xf2c94c).setTitle(th ? '🟨 ห้องโฟกัส' : '🟨 Focus room')
      .setDescription(done
        ? (th ? `ครบ ${focus.plan.rounds} รอบแล้ว! โฟกัสรวม **${focus.total} นาที**` : `All ${focus.plan.rounds} rounds done! **${focus.total} minutes** of focus.`)
        : [
          th ? `รอบ **${focus.round}/${focus.plan.rounds}** · ${focus.phase === 'focus' ? '**กำลังโฟกัส**' : '**พัก**'}` : `Round **${focus.round}/${focus.plan.rounds}** · ${focus.phase === 'focus' ? '**Focus**' : '**Break**'}`,
          (th ? 'จบ ' : 'Ends ') + `<t:${end}:R>`,
          '', `🔊 <#${session.channelId}> · ${listeners(guild, session).length} ${th ? 'คน' : 'people'}`,
        ].join('\n'))
      .setFooter({ text: th ? 'นับเวลาโฟกัสให้คนที่อยู่ในห้องเสียงตอนจบรอบ · /focus stats' : 'Focus time counts for everyone in voice when a round ends · /focus stats' })
    const text = channel as TextBasedChannel & { send: (body: object) => Promise<{ id: string }>; messages: { edit: (id: string, body: object) => Promise<unknown> } }
    try {
      if (focus.messageId) await text.messages.edit(focus.messageId, { embeds: [embed] })
      else focus.messageId = (await text.send({ embeds: [embed], allowedMentions: { parse: [] } })).id
    } catch {
      focus.messageId = null
    }
  }

  function nextFocusStep(guild: Guild, session: Session) {
    const focus = session.focus
    if (!focus || sessions.get(guild.id) !== session) return
    void serialize(guild.id, async () => {
      if (focus.phase === 'focus') {
        await creditFocus(guild, session, focus.plan.focus)
        if (focus.round >= focus.plan.rounds) {
          say(guild.id, session, focusLine({ phase: 'done', round: focus.round, plan: focus.plan, total: focus.total }, focus.locale))
          await showFocus(guild, session, true)
          session.focus = null
          // Let the last announcement play, then leave.
          setTimeout(() => { void serialize(guild.id, () => disconnect(guild.id, session)).catch(() => {}) }, 15_000).unref()
          return
        }
        startFocusPhase(guild, session, 'break')
      } else {
        focus.round++
        startFocusPhase(guild, session, 'focus')
      }
    }).catch(() => log.error('Prism could not advance a focus timer.'))
  }

  function startFocusPhase(guild: Guild, session: Session, phase: 'focus' | 'break') {
    const focus = session.focus
    if (!focus) return
    const minutes = phase === 'focus' ? focus.plan.focus : focus.plan.rest
    Object.assign(focus, { phase, startedAt: Date.now(), endsAt: Date.now() + minutes * 60_000 })
    say(guild.id, session, focusLine({ phase, round: focus.round, plan: focus.plan }, focus.locale))
    void showFocus(guild, session)
    focus.timer = setTimeout(() => nextFocusStep(guild, session), minutes * 60_000)
    focus.timer.unref()
  }

  // Shared by the music slash commands and the dashboard (the member's language). Returns the reply instead of sending it.
  // remote: a dashboard request. The member needs Manage Server instead of being in the voice channel, and controls
  // the session where Prism already plays; starting playback still joins the member's own voice channel.
  async function handle(guild: Guild, member: GuildMember | null, command: PlaybackCommand, locale: Locale, remote = false): Promise<Reply> {
    const say = (key: CopyKey, values?: Record<string, string | number>, playing = false): Reply => ({ text: text(locale, key, values), playing })
    const guildId = guild.id
    const existing = sessions.get(guildId)
    if (remote && !member?.permissions.has(PermissionFlagsBits.ManageGuild)) return say('dashboardManager', {}, !!existing?.queue.current)
    const channel = remote && existing ? guild.channels.cache.get(existing.channelId) : member?.voice.channel
    if (!member || channel?.type !== ChannelType.GuildVoice) return say(remote && command.type !== 'play' ? 'nothingPlaying' : 'joinVoice')
    // Random voice room panel: moves the member, never touches Prism's own voice connection.
    if (command.type === 'voice-random') {
      if (command.mode === 'leave') return member.voice.disconnect('Prism random voice panel').then(() => say('voiceLeft'), () => say('voiceMoveFailed'))
      const me = guild.members.me ?? await guild.members.fetchMe()
      const rooms = [...guild.channels.cache.values()].filter((room): room is VoiceChannel => room.type === ChannelType.GuildVoice
        && room.id !== channel.id && room.id !== guild.afkChannelId && !isHiddenFromBot(room)
        && !!room.permissionsFor(member)?.has([PermissionFlagsBits.ViewChannel, PermissionFlagsBits.Connect])
        && !!room.permissionsFor(me)?.has([PermissionFlagsBits.ViewChannel, PermissionFlagsBits.Connect, PermissionFlagsBits.MoveMembers])
        && (!room.userLimit || room.members.size < room.userLimit))
        .filter(room => {
          const people = room.members.filter(person => !person.user.bot).size
          return command.mode === 'any' || (command.mode === 'busy' ? people > 0 : people === 0)
        })
      const room = rooms[Math.floor(Math.random() * rooms.length)]
      if (!room) return say('voiceNoRoom')
      return member.voice.setChannel(room, 'Prism random voice panel').then(() => say('voiceMoved', { channel: `<#${room.id}>` }), () => say('voiceMoveFailed'))
    }
    const mustStay = !remote || !existing
    let session = existing
    if (command.type === 'focus-stop') {
      if (!session?.focus) return say('focusOff')
      await creditFocus(guild, session, session.focus.phase === 'focus' ? Math.floor((Date.now() - session.focus.startedAt) / 60_000) : 0)
      await disconnect(guildId, session)
      return say('focusStopped')
    }
    if (session?.focus && command.type !== 'queue') return say('focusBusy')
    if (command.type === 'tts-leave') {
      if (!session?.tts) return say('ttsOff')
      await disconnect(guildId, session)
      return say('ttsLeft')
    }
    if (session && channel.id !== session.channelId) return say('otherChannel')
    if (command.type === 'tts-voice') {
      if (!session?.tts) return say('ttsOff')
      session.tts.lang = command.lang
      return say('ttsVoice', { voice: languageName(command.lang, locale) })
    }
    if (command.type === 'focus-start') {
      if (session) return say(session.tts ? 'ttsBusy' : 'ttsMusicBusy', {}, !!session.queue.current)
      if (!nodeVersionVerified || !lavalink.nodes.get(nodeOption.identifier)?.connected) return say('reconnecting')
      const botMember = guild.members.me ?? await guild.members.fetchMe()
      if (!channel.permissionsFor(botMember)?.has([PermissionFlagsBits.ViewChannel, PermissionFlagsBits.Connect, PermissionFlagsBits.Speak])) {
        return say('needPermissions')
      }
      const joined = await connect(channel)
      if (!joined) return say('connectFailed')
      const plan = { focus: command.focus, rest: command.rest, rounds: command.rounds }
      joined.tts = { textChannelId: command.textChannelId, lang: locale === 'en' ? 'en' : 'th', lines: [], speaking: null, lastSpeakerId: null, readChat: false }
      joined.focus = { plan, textChannelId: command.textChannelId, locale, round: 1, phase: 'focus', startedAt: 0, endsAt: 0, timer: null, messageId: null, total: 0 }
      startFocusPhase(guild, joined, 'focus')
      return say('focusStarted', plan)
    }
    if (command.type === 'tts-join') {
      const voice = languageName(command.lang, locale)
      if (session?.tts) {
        Object.assign(session.tts, { textChannelId: command.textChannelId, lang: command.lang })
        return say('ttsMoved', { channel: command.textChannelId, voice })
      }
      if (session) return say('ttsMusicBusy', {}, !!session.queue.current)
      if (!nodeVersionVerified || !lavalink.nodes.get(nodeOption.identifier)?.connected) return say('reconnecting')
      const botMember = guild.members.me ?? await guild.members.fetchMe()
      if (!channel.permissionsFor(botMember)?.has([PermissionFlagsBits.ViewChannel, PermissionFlagsBits.Connect, PermissionFlagsBits.Speak])) {
        return say('needPermissions')
      }
      const joined = await connect(channel)
      if (!joined) return say('connectFailed')
      joined.tts = { textChannelId: command.textChannelId, lang: command.lang, lines: [], speaking: null, lastSpeakerId: null, readChat: true }
      return say('ttsJoined', { channel: command.textChannelId, voice })
    }
    if (session?.tts && (command.type === 'play' || command.type === 'join')) return say('ttsBusy')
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

    if (command.type === 'join') {
      if (session) return say('alreadyJoined', {}, !!session.queue.current)
      const node = nodeVersionVerified && lavalink.nodes.get(nodeOption.identifier)?.connected
      if (!node) return say('reconnecting')
      const botMember = guild.members.me ?? await guild.members.fetchMe()
      if (!channel.permissionsFor(botMember)?.has([PermissionFlagsBits.ViewChannel, PermissionFlagsBits.Connect, PermissionFlagsBits.Speak])) {
        return say('needPermissions')
      }
      const joined = await connect(channel)
      if (!joined) return say('connectFailed')
      leaveWhenIdle(guildId, joined, 300_000)
      return say('joined')
    }

    if (!session?.queue.current) {
      if (session && command.type === 'stop' && member.permissions.has(PermissionFlagsBits.ManageGuild)) await disconnect(guildId)
      return say('nothingPlaying')
    }
    if (command.type === 'queue') {
      if (remote) return { text: locale === 'th' ? 'โหลดคิวแล้ว' : 'Queue refreshed.', playing: true }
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
    if (command.type === 'loop') {
      const mode = session.queue.cycleLoop()
      return say(mode === 'track' ? 'loopTrack' : mode === 'queue' ? 'loopQueue' : 'loopOff', {}, true)
    }
    if (command.type === 'volume') {
      const { lower, higher } = volumeSteps(session.player.volume)
      if (!command.exact && (command.value === session.player.volume || (command.value !== lower && command.value !== higher))) return say('stalePanel', {}, true)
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
    const member = guild ? await guild.members.fetch({ user: request.userId, force: !!request.panel || !!request.remote }).catch(() => null) : null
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
          const tracks = await queueStore.playlist(guild.id, command.playlistId).catch(() => null)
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
      return { ...reply, text: dashboardReply(reply.text, snapshot(guild.id)) }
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
        return withCard(await handle(guild, member, command, request.locale))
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
      if (connection === nodeConnection) {
        nodeVersionVerified = true
        void sourceHealth.probe(lavalink.nodes.get(nodeOption.identifier))
      }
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

  client.on(Events.VoiceStateUpdate, (_, state) => {
    const watched = sessions.get(state.guild.id)
    // TTS has nobody to read to once every member has left its voice channel.
    if (watched?.tts && state.id !== client.user?.id) {
      const room = state.guild.channels.cache.get(watched.channelId)
      if (room?.isVoiceBased() && !room.members.some(item => !item.user.bot)) {
        void serialize(state.guild.id, () => disconnect(state.guild.id, watched)).catch(() => {})
      }
      return
    }
    if (state.id !== client.user?.id) return
    const session = sessions.get(state.guild.id)
    if (session && state.channelId !== session.channelId) {
      void serialize(state.guild.id, () => disconnect(state.guild.id, session)).catch(() => {})
    }
  })
  // The music room: a member's message is a song request. It is removed, played like /play, and answered with a
  // card that disappears after 20 seconds, so the room keeps only the panel.
  client.on(Events.MessageCreate, message => {
    if (!message.inGuild() || message.author.bot || message.system || shuttingDown) return
    if (config.guildIds && !config.guildIds.has(message.guildId)) return
    const room = findSetupRoom(message.guildId)
    if (room?.id !== message.channelId) {
      onTtsMessage(message)
      return
    }
    const query = shortMusicLink(message.content.replace(/\s+/g, ' ').trim()).slice(0, 200)
    void message.delete().catch(() => {})
    if (!query) return
    const locale: Locale = message.guild.preferredLocale?.startsWith('en') ? 'en' : 'th'
    void (async () => {
      const member = message.member ?? await message.guild.members.fetch(message.author.id).catch(() => null)
      const reply = await serialize(message.guildId, async () => {
        try {
          return await handle(message.guild, member, { type: 'play', query }, locale)
        } finally {
          refreshSetupPanel(message.guildId)
        }
      }).catch(() => ({ text: text(locale, 'failed'), playing: false } as Reply))
      if (reply.notice) void queueSql.run(sql => countActivity(sql, message.guildId!, 'music', [message.author.id], 1)).catch(() => {})
      const sent = await room.send(reply.notice
        ? { embeds: [requestCard(reply.notice.track, reply.notice.position, message.author.id)], allowedMentions: { parse: [] } }
        : { content: `<@${message.author.id}> ${reply.text}`, allowedMentions: { users: [message.author.id] } })
      setTimeout(() => { void sent.delete().catch(() => {}) }, 20_000).unref()
    })().catch(() => log.warn('Prism could not answer a song request in the music room.'))
  })

  // Every server the bot is in, unless PRISM_MUSIC_GUILD_IDS limits it.
  const musicGuilds = () => [...client.guilds.cache.keys()].filter(id => !config.guildIds || config.guildIds.has(id))
  client.once(Events.ClientReady, readyClient => {
    lavalink.init(readyClient.user.id)
    log.info('Prism Music connected to the Discord Gateway.')
    for (const guildId of musicGuilds()) refreshSetupPanel(guildId)
  })
  client.on(Events.GuildCreate, guild => { if (!config.guildIds || config.guildIds.has(guild.id)) refreshSetupPanel(guild.id) })
  client.on(Events.Error, () => log.error('Discord Gateway connection error.'))

  const probeTimer = setInterval(() => {
    if (nodeVersionVerified) void sourceHealth.probe(lavalink.nodes.get(nodeOption.identifier))
  }, 30 * 60_000)
  probeTimer.unref()
  // Reported so the dashboard can tell "online but can't read music requests" (wrong database password) from offline.
  const queueHealth = createQueueHealth()
  const stopShardReporter = startShardReporter(client, () => ({
    lavalink: nodeVersionVerified ? 'ready' : 'connecting', sources: sourceHealth.report(),
    tts: { voice: cloudTts ? 'cloud' : 'translate', cloud: ttsCounts.cloud, fallback: ttsCounts.fallback },
    queue: queueHealth.report(),
  }))

  // /music: requests the website queued for this worker's servers.
  const queueSql = recoverablePool(() => postgres(queueUrl, {
    query_timeout: 5, queue_timeout: 5, max_pipeline: 1,
    prepare: false, fetch_types: false, max: 2, idle_timeout: 30, connect_timeout: 5, ssl: databaseTls(new URL(queueUrl).hostname),
  }))
  const queueStore: ReturnType<typeof sqlMusicQueueStore> = {
    async claim(ids) {
      const rows = await queueSql.run(sql => sqlMusicQueueStore(sql).claim(ids))
      queueHealth.ok()
      if (queueInterrupted) {
        queueInterrupted = false
        log.info('Music queue polling recovered.')
      }
      return rows
    },
    finish: (id, reply) => queueSql.run(sql => sqlMusicQueueStore(sql).finish(id, reply), true),
    playlist: (guild, id) => queueSql.run(sql => sqlMusicQueueStore(sql).playlist(guild, id), true),
    prune: () => queueSql.run(sql => sqlMusicQueueStore(sql).prune()),
  }
  let queueInterrupted = false
  const musicQueue = startMusicQueue({
    store: queueStore,
    guildIds: musicGuilds,
    run: request => shuttingDown || !client.isReady() ? Promise.resolve({ text: text(request.locale, 'reconnecting'), playing: false }) : handleQueued(request),
    failed: locale => text(locale, 'failed'),
    onError: (stage, error) => {
      if (stage === 'claim' || stage === 'prune') queueInterrupted = true
      if (stage === 'claim') queueHealth.failed(error)
      // Say why (wrong password, wrong host, ...) without printing the connection string.
      const reason = error instanceof Error ? [(error as { code?: string }).code, error.message].filter(Boolean).join(': ') : String(error)
      log.error('The /music request queue failed (%s): %s', stage, reason.replaceAll(queueUrl, '[database URL]'))
    },
  })

  function stop() {
    if (shuttingDown) return
    shuttingDown = true
    stopShardReporter()
    clearInterval(probeTimer)
    clipServer?.close()
    for (const timer of panelTimers.values()) clearTimeout(timer)
    panelTimers.clear()
    musicQueue.stop()
    void queueSql.end().catch(() => {})
    if (reconnectTimer) clearTimeout(reconnectTimer)
    const activeGuilds = new Set([...sessions.keys(), ...operations.keys()])
    void Promise.allSettled([...activeGuilds].map(guildId => serialize(guildId, () => disconnect(guildId)))).finally(() => {
      closeLavalink(lavalink)
      client.destroy()
    })
  }

  process.once('SIGINT', stop)
  process.once('SIGTERM', stop)

  await client.login(config.token).catch((error: unknown) => {
    stopShardReporter()
    clearInterval(probeTimer)
    musicQueue.stop()
    void queueSql.end().catch(() => {})
    // The music room and /tts read messages, so the bot needs Message Content Intent in the Developer Portal.
    if (/disallowed intents/i.test(error instanceof Error ? error.message : '')) {
      throw new Error('Discord refused the Message Content intent. Turn on Message Content Intent (Developer Portal → Bot), then restart.')
    }
    throw new Error('Discord login failed. Check the bot token.')
  })
}

await run().catch(error => {
  log.error(error instanceof Error ? error.message : 'Prism Music startup failed.')
  client.destroy()
  process.exitCode = 1
})

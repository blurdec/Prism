import { spawn, spawnSync } from 'node:child_process'
import { ChannelType, PermissionFlagsBits as P } from 'discord.js'
import { displayTrack, findTrack, listTracks } from './music-files.mjs'

export const ffmpeg = () => process.env.PRISM_FFMPEG || 'ffmpeg'
export function ffmpegAvailable() {
  return spawnSync(ffmpeg(), ['-version'], { stdio: 'ignore', timeout: 4000 }).status === 0
}

export function createMusic(folder) {
  const sessions = new Map()
  let audio

  function end(session) {
    if (sessions.get(session.guildId) !== session) return
    sessions.delete(session.guildId)
    clearTimeout(session.timer)
    session.process?.kill()
    session.player.stop(true)
    if (session.connection.state.status !== audio.VoiceConnectionStatus.Destroyed) session.connection.destroy()
  }

  function advance(session) {
    if (sessions.get(session.guildId) !== session) return
    clearTimeout(session.timer)
    session.process?.kill()
    session.process = null
    session.current = session.queue.shift()
    if (!session.current) {
      session.timer = setTimeout(() => end(session), 60_000)
      session.timer.unref()
      return
    }
    const source = spawn(ffmpeg(), [
      '-nostdin', '-hide_banner', '-loglevel', 'error', '-protocol_whitelist', 'file,pipe',
      '-i', session.current.path, '-vn', '-ac', '2', '-ar', '48000', '-c:a', 'libopus', '-f', 'ogg', 'pipe:1',
    ], { stdio: ['ignore', 'pipe', 'ignore'] })
    session.process = source
    source.once('error', error => {
      if (session.process !== source) return
      console.error('Prism audio file:', error.code ?? error.name)
      if (!session.player.stop(true)) advance(session)
    })
    session.player.play(audio.createAudioResource(source.stdout, { inputType: audio.StreamType.OggOpus }))
  }

  async function connect(guild, channel) {
    audio ??= await import('@discordjs/voice')
    const player = audio.createAudioPlayer()
    const connection = audio.joinVoiceChannel({
      channelId: channel.id, guildId: guild.id, adapterCreator: guild.voiceAdapterCreator, selfDeaf: true,
    })
    const session = { guildId: guild.id, channelId: channel.id, player, connection, queue: [] }
    sessions.set(guild.id, session)
    player.on(audio.AudioPlayerStatus.Idle, () => advance(session))
    player.on('error', error => {
      console.error('Prism audio player:', error.name)
    })
    connection.on('error', error => console.error('Prism voice transport:', error.name))
    connection.once(audio.VoiceConnectionStatus.Destroyed, () => end(session))
    connection.on(audio.VoiceConnectionStatus.Disconnected, () => {
      void audio.entersState(connection, audio.VoiceConnectionStatus.Ready, 8000).catch(() => end(session))
    })
    try {
      await audio.entersState(connection, audio.VoiceConnectionStatus.Ready, 15_000)
      connection.subscribe(player)
      return session
    } catch (error) {
      end(session)
      throw error
    }
  }

  async function run(interaction) {
    const { guild, member, options } = interaction
    const command = options.getSubcommand()
    if (command === 'tracks') {
      const tracks = await listTracks(folder)
      return tracks.length
        ? ['🎵 **เพลงที่เปิดได้** · ใช้ชื่อไฟล์กับ /music play', ...tracks.slice(0, 20).map(track => `• ${displayTrack(track)}`)].join('\n')
        : 'ยังไม่มีเพลง ให้ผู้ดูแลวางไฟล์เสียงในโฟลเดอร์เพลงของ Prism'
    }
    const room = member.voice.channel
    if (room?.type !== ChannelType.GuildVoice) return 'เข้าห้องเสียงก่อนใช้คำสั่งนี้'
    let session = sessions.get(guild.id)
    if (session && session.channelId !== room.id) return 'Prism กำลังเปิดเพลงในห้องอื่น'
    if (command === 'play') {
      const track = findTrack(await listTracks(folder), options.getString('track', true))
      if (!track) return 'ไม่พบชื่อนี้ ใช้ /music tracks แล้วใส่ชื่อไฟล์พร้อมนามสกุล'
      if (!session) {
        const bot = guild.members.me ?? await guild.members.fetchMe()
        if (!room.permissionsFor(bot)?.has([P.ViewChannel, P.Connect, P.Speak])) return 'Prism ต้องมีสิทธิ์เข้าห้องและพูดในห้องนี้'
        if (!ffmpegAvailable()) return 'โฮสต์ของ Prism ยังไม่มี FFmpeg'
        session = await connect(guild, room)
        if (!room.members.some(user => !user.user.bot)) {
          end(session)
          return 'เข้าห้องเสียงแล้วลองอีกครั้ง'
        }
      }
      if (session.queue.length >= 20) return 'คิวเต็ม 20 เพลงแล้ว'
      session.queue.push(track)
      if (!session.current) advance(session)
      return `เพิ่ม **${displayTrack(track)}** ลงคิวแล้ว`
    }
    if (!session) return 'ห้องนี้ยังไม่มีคิวเพลง'
    if (command === 'queue') {
      return [
        session.current ? `🎵 กำลังเล่น **${displayTrack(session.current)}**` : 'ไม่มีเพลงกำลังเล่น',
        ...session.queue.map((track, i) => `${i + 1}. ${displayTrack(track)}`),
      ].join('\n')
    }
    if (command === 'pause') return session.player.pause() ? 'หยุดเพลงชั่วคราวแล้ว' : 'ไม่มีเพลงที่หยุดได้ในตอนนี้'
    if (command === 'resume') return session.player.unpause() ? 'เล่นเพลงต่อแล้ว' : 'ไม่มีเพลงที่หยุดชั่วคราว'
    if (command === 'skip') return session.player.stop(true) ? 'ข้ามเพลงแล้ว' : 'ไม่มีเพลงให้ข้าม'
    if (command === 'clearqueue') {
      session.queue.length = 0
      return 'ล้างเพลงที่รออยู่ในคิวแล้ว'
    }
    if (command === 'leave') {
      end(session)
      return 'Prism ออกจากห้องเสียงแล้ว'
    }
  }

  return {
    run,
    prune(channel) {
      const session = sessions.get(channel.guild.id)
      if (session?.channelId === channel.id && !channel.members.some(user => !user.user.bot)) end(session)
    },
    close() {
      for (const session of sessions.values()) end(session)
    },
  }
}

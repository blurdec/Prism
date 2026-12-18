import {
  ContainerBuilder, EmbedBuilder, MediaGalleryBuilder, MediaGalleryItemBuilder,
  SectionBuilder, SeparatorBuilder, TextDisplayBuilder, ThumbnailBuilder, escapeMarkdown,
  type ActionRowBuilder, type ButtonBuilder,
} from 'discord.js'
import type { PlaybackTrack } from './lavalink.js'

function timestamp(ms: number) {
  const seconds = Math.floor(ms / 1_000)
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`
}

export const setupPanelMarker = 'Prism Music · Setup panel'
export const setupPanelCaption = '-# ' + setupPanelMarker
const brandOrigin = 'https://prism-bot-community.vercel.app'
export const musicAccent = 0xb99af7
const avatar = brandOrigin + '/brand/prism-avatar.webp'
const banner = brandOrigin + '/brand/prism-music-banner.webp'

export type RoomState = {
  current: { track: PlaybackTrack; requestedBy: string } | null
  waiting: readonly PlaybackTrack[]
  paused: boolean
  voiceId: string | null
  rows: ActionRowBuilder<ButtonBuilder>[]
}

/** The request button under the room panel opens a search box (the website answers it with a modal). */
export const requestButtonId = 'prism:music:request'

/**
 * The music room panel from /setup: what is playing, who asked for it and what is next, the banner, then the
 * controls. Members type a song name or paste a link in the room itself to play it. Bilingual, without ads.
 */
export function roomPanel(state: RoomState) {
  const { current } = state
  const voice = state.voiceId ? `<#${state.voiceId}>` : null
  let body: string
  if (!current) {
    body = [
      '-# Prism Music · ห้องเพลง',
      '### พิมพ์ชื่อเพลงหรือวางลิงก์ในห้องนี้เพื่อเล่น',
      'Type a song name or paste a link in this channel to play.',
      voice ? `-# เข้า ${voice} ก่อน แล้วพิมพ์ชื่อเพลงหรือกดปุ่มขอเพลง · Join ${voice} first.` : '-# เข้าห้องเสียงก่อน แล้วพิมพ์ชื่อเพลงหรือกดปุ่มขอเพลง · Join a voice channel first.',
    ].join('\n')
  } else {
    const { track } = current
    const facts = [track.artist ? `**${escapeMarkdown(track.artist).slice(0, 100)}**` : null, track.durationMs ? `\`${timestamp(track.durationMs)}\`` : null]
      .filter(Boolean).join('  ·  ')
    body = [
      `-# ${state.paused ? '⏸ หยุดชั่วคราว · Paused' : '▶ กำลังเล่น · Now playing'}`,
      `## ${escapeMarkdown(track.title).slice(0, 200)}`,
      facts,
      `ขอโดย <@${current.requestedBy}>${voice ? `  ·  ${voice}` : ''}`,
    ].filter(Boolean).join('\n')
  }
  const panel = new ContainerBuilder().setAccentColor(musicAccent)
    .addSectionComponents(new SectionBuilder().addTextDisplayComponents(new TextDisplayBuilder().setContent(body))
      .setThumbnailAccessory(new ThumbnailBuilder().setURL(avatar).setDescription('Prism Music')))
  // While a song plays its cover art takes the banner's place, so the panel itself becomes the "now playing" card.
  const picture = current ? current.track.artworkUrl ?? banner : banner
  panel.addMediaGalleryComponents(new MediaGalleryBuilder().addItems(new MediaGalleryItemBuilder().setURL(picture)
    .setDescription(current?.track.artworkUrl ? 'Album artwork' : 'Prism Music banner')))
  if (current && state.waiting.length) {
    const entries = state.waiting.slice(0, 5).map((track, index) => `\`${index + 1}\` ${escapeMarkdown(track.title).slice(0, 75)}`)
    if (state.waiting.length > entries.length) entries.push(`-# และอีก ${state.waiting.length - entries.length} เพลง`)
    panel.addTextDisplayComponents(new TextDisplayBuilder().setContent(`**คิวถัดไป · Up next** — ${state.waiting.length} เพลง\n${entries.join('\n')}`))
  }
  if (state.rows.length) panel.addSeparatorComponents(new SeparatorBuilder()).addActionRowComponents(...state.rows)
  return panel.addTextDisplayComponents(new TextDisplayBuilder().setContent(setupPanelCaption))
}

/**
 * Posted in the room after a member types a song, removed again after a short while. Same look as the panel:
 * Prism's colour and avatar, the song in large type, the cover art big underneath.
 */
export function requestCard(track: PlaybackTrack, position: number, userId: string) {
  const facts = [track.artist ? `**${escapeMarkdown(track.artist).slice(0, 100)}**` : null, track.durationMs ? `\`${timestamp(track.durationMs)}\`` : null].filter(Boolean).join('  ·  ')
  const embed = new EmbedBuilder().setColor(musicAccent)
    .setAuthor({ name: position === 0 ? 'กำลังเล่น · Now playing' : `เพิ่มเข้าคิวแล้ว · ลำดับที่ ${position}`, iconURL: avatar })
    .setTitle(escapeMarkdown(track.title).slice(0, 256))
    .setDescription([facts, `ขอโดย <@${userId}>`].filter(Boolean).join('\n'))
    .setImage(track.artworkUrl ?? banner)
    .setFooter({ text: 'Prism Music · พิมพ์ชื่อเพลงในห้องนี้เพื่อเพิ่มคิว', iconURL: avatar })
  return embed
}

export function setupPanelMessageId(topic: string | null) {
  const pointers = (topic ?? '').split('\n').flatMap(line => {
    const match = /^Prism Music panel: ([1-9]\d{16,19})$/.exec(line)
    return match?.[1] && BigInt(match[1]) <= 18446744073709551615n ? [match[1]] : []
  })
  return pointers.length === 1 ? pointers[0] ?? null : null
}

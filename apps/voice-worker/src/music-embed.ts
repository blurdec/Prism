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

function progress(position: number, duration: number) {
  const elapsed = Number.isFinite(position) ? Math.max(0, Math.min(duration, position)) : 0
  const units = Math.round(elapsed / duration * 12)
  return `\`${'━'.repeat(units)}${'─'.repeat(12 - units)}\`  ${timestamp(elapsed)} / ${timestamp(duration)}`
}

export function musicQueueEmbed(current: PlaybackTrack | null, waiting: readonly PlaybackTrack[], playback: { paused: boolean; position: number }, prefix: string) {
  const embed = new EmbedBuilder().setColor(0xa68af0).setAuthor({ name: 'Prism Music' })
  if (!current) {
    return embed.setTitle('Queue is empty').setDescription(`Request a track with \`${prefix} play <song title>\`.`)
  }

  const lines = [current.artist ? escapeMarkdown(current.artist) : 'Unknown artist']
  if (current.durationMs) lines.push(progress(playback.position, current.durationMs))
  embed.setTitle(escapeMarkdown(current.title).slice(0, 256)).setDescription(lines.join('\n'))
    .setFooter({ text: playback.paused ? 'Paused' : 'Now playing' })
  if (current.artworkUrl) embed.setThumbnail(current.artworkUrl)

  if (waiting.length) {
    const entries = waiting.slice(0, 10).map((track, index) => `${index + 1}. ${escapeMarkdown(track.title).slice(0, 75)}`)
    if (waiting.length > entries.length) entries.push(`And ${waiting.length - entries.length} more`)
    embed.addFields({ name: `Next up · ${waiting.length} queued`, value: entries.join('\n') })
  } else {
    embed.addFields({ name: 'Queue is empty', value: `Request the next song with \`${prefix} play <song title>\`.` })
  }
  return embed
}

export const setupPanelMarker = 'Prism Music · Setup panel'
export const setupPanelCaption = '-# ' + setupPanelMarker
const brandOrigin = 'https://prism-bot-community.vercel.app'
export const musicAccent = 0xb99af7
const avatar = brandOrigin + '/brand/prism-avatar.webp'
const banner = brandOrigin + '/brand/prism-music-banner.webp'

export function musicPanel(embed: EmbedBuilder, state: 'Ready to play' | 'Paused' | 'Now playing', rows: ActionRowBuilder<ButtonBuilder>[]) {
  const detail = embed.toJSON()
  const text = new TextDisplayBuilder().setContent(`-# Prism Music · ${state}\n### ${detail.title}\n${detail.description ?? ''}`)
  const panel = new ContainerBuilder().setAccentColor(musicAccent)
  if (detail.thumbnail?.url) {
    panel.addSectionComponents(new SectionBuilder().addTextDisplayComponents(text)
      .setThumbnailAccessory(new ThumbnailBuilder().setURL(detail.thumbnail.url).setDescription('Album artwork')))
  } else {
    panel.addTextDisplayComponents(text)
  }
  if (detail.fields?.length) {
    panel.addTextDisplayComponents(new TextDisplayBuilder().setContent(detail.fields.map(({ name, value }) => `**${name}**\n${value}`).join('\n\n')))
  }
  panel.addMediaGalleryComponents(new MediaGalleryBuilder().addItems(new MediaGalleryItemBuilder().setURL(banner).setDescription('Prism Music banner')))
  if (rows.length) panel.addSeparatorComponents(new SeparatorBuilder()).addActionRowComponents(...rows)
  return panel.addTextDisplayComponents(new TextDisplayBuilder().setContent(setupPanelCaption))
}

export function musicRequestEmbed(track: PlaybackTrack, queuePosition: number) {
  const queued = queuePosition > 0
  const metadata = [track.artist && escapeMarkdown(track.artist), track.durationMs && timestamp(track.durationMs)].filter(Boolean)
  const embed = new EmbedBuilder().setColor(musicAccent)
    .setAuthor({ name: queued ? 'Prism Music · Added to queue' : 'Prism Music · Now playing', iconURL: avatar })
    .setTitle(escapeMarkdown(track.title).slice(0, 256))
  if (metadata.length) embed.setDescription(metadata.join(' · '))
  if (track.artworkUrl) embed.setThumbnail(track.artworkUrl)
  if (queued) embed.setFooter({ text: `Queue position ${queuePosition}` })
  return embed
}

export function setupPanelMessageId(topic: string | null) {
  const pointers = (topic ?? '').split('\n').flatMap(line => {
    const match = /^Prism Music panel: ([1-9]\d{16,19})$/.exec(line)
    return match?.[1] && BigInt(match[1]) <= 18446744073709551615n ? [match[1]] : []
  })
  return pointers.length === 1 ? pointers[0] ?? null : null
}

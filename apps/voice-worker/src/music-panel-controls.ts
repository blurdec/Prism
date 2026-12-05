import { ActionRowBuilder, ButtonBuilder, ButtonStyle } from 'discord.js'

const names = ['stop', 'previous', 'pause', 'resume', 'skip', 'shuffle'] as const
type Icon = typeof names[number]
export type MusicIcons = Partial<Record<Icon, string>>
const snowflake = (value: string) => /^[1-9]\d{16,19}$/.test(value) && BigInt(value) <= 18446744073709551615n

export function musicIcons(value: string | undefined): MusicIcons {
  const entries = (value ?? '').split(',').flatMap(part => {
    const [name, id] = part.trim().split('=')
    return name && id && names.some(key => key === name) && snowflake(id) ? [[name, id]] : []
  })
  return Object.fromEntries(entries)
}

export function volumeSteps(volume: number) {
  return { lower: Math.max(0, volume - 10), higher: Math.min(100, volume + 10) }
}

export function playbackRows(state: { id: string; paused: boolean; previous: boolean; waiting: number; volume: number }, icons: MusicIcons = {}) {
  const control = (action: Icon, label: string, style: ButtonStyle, disabled = false) => {
    const button = new ButtonBuilder().setStyle(style).setCustomId(`prism:music:${action}:${state.id}`).setDisabled(disabled)
    const icon = icons[action]
    return icon ? button.setEmoji({ id: icon, name: `prism_${action}` }) : button.setLabel(label)
  }
  const { lower, higher } = volumeSteps(state.volume)
  return [
    new ActionRowBuilder<ButtonBuilder>().addComponents(
      control('stop', 'Stop', ButtonStyle.Danger),
      control('previous', 'Previous', ButtonStyle.Secondary, !state.previous),
      state.paused ? control('resume', 'Resume', ButtonStyle.Primary) : control('pause', 'Pause', ButtonStyle.Primary),
      control('skip', 'Next', ButtonStyle.Secondary),
      control('shuffle', 'Shuffle', ButtonStyle.Secondary, state.waiting < 2),
    ),
    new ActionRowBuilder<ButtonBuilder>().addComponents(
      new ButtonBuilder().setStyle(ButtonStyle.Secondary).setLabel('Volume −10').setDisabled(lower === state.volume)
        .setCustomId(`prism:music:volume:${state.id}:${lower}`),
      new ButtonBuilder().setStyle(ButtonStyle.Secondary).setLabel('Volume +10').setDisabled(higher === state.volume)
        .setCustomId(`prism:music:volume:${state.id}:${higher}`),
    ),
  ]
}

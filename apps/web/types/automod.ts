export const autoModKinds = ['content', 'mentions'] as const
export type AutoModKind = typeof autoModKinds[number]

export type AutoModRule = {
  kind: AutoModKind
  source: 'prism' | 'discord' | 'none'
  enabled: boolean
  blocks: boolean
  mentionLimit: number
  detectRaids: boolean
}

export type AutoModChange = Pick<AutoModRule, 'kind' | 'enabled' | 'mentionLimit' | 'detectRaids'>

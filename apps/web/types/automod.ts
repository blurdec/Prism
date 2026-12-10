export const autoModKinds = ['content', 'mentions', 'scam'] as const
export type AutoModKind = typeof autoModKinds[number]

export type AutoModRule = {
  kind: AutoModKind
  source: 'prism' | 'discord' | 'none'
  enabled: boolean
  blocks: boolean
  mentionLimit: number
  detectRaids: boolean
  /** Scam links: where Discord posts an alert (null: no alert), and how long the sender is timed out (0: no timeout). */
  alertChannelId: string | null
  timeoutMinutes: number
}

export type AutoModChange = Pick<AutoModRule, 'kind' | 'enabled' | 'mentionLimit' | 'detectRaids' | 'alertChannelId' | 'timeoutMinutes'>

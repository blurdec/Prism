export type InteractionTarget = {
  applicationId: string
  token: string
  receivedAt: number
}

export type Interaction =
  | { type: 1 }
  | (InteractionTarget & { type: 2; command: string; commandType: number })
  | (InteractionTarget & { type: 3; customId: string; componentType: number })
  | (InteractionTarget & { type: 4 })
  | (InteractionTarget & { type: 5; customId: string; components: unknown[] })

export type MessageBody = {
  content: string
  allowed_mentions: { parse: [] }
  // An empty list removes a message's buttons (a finished blackjack round).
  components?: {
    type: 1
    components: { type: 2; style: 1 | 2; label: string; custom_id: string }[]
  }[]
}

export function isSnowflake(value: unknown): value is string {
  return typeof value === 'string'
    && /^[1-9][0-9]{0,19}$/.test(value)
    && (value.length < 20 || value <= '18446744073709551615')
}

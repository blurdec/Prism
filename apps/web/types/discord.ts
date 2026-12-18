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

export type MessageButton = { type: 2; style: 1 | 2; label: string; custom_id: string }
export type LinkButton = { type: 2; style: 5; label: string; url: string }
export type StringSelect = {
  type: 3; custom_id: string; placeholder?: string
  options: { label: string; value: string; description?: string; default?: boolean }[]
}
export type MessageEmbed = {
  title?: string; description?: string; color?: number; url?: string
  fields?: { name: string; value: string; inline?: boolean }[]
  footer?: { text: string; icon_url?: string }
  author?: { name: string; icon_url?: string }
  thumbnail?: { url: string }
  image?: { url: string }
}

export type MessageBody = {
  content: string
  allowed_mentions: { parse: [] }
  embeds?: MessageEmbed[]
  // An empty list removes a message's buttons (a finished blackjack round).
  components?: {
    type: 1
    components: (MessageButton | LinkButton | StringSelect)[]
  }[]
}

export function isSnowflake(value: unknown): value is string {
  return typeof value === 'string'
    && /^[1-9][0-9]{0,19}$/.test(value)
    && (value.length < 20 || value <= '18446744073709551615')
}

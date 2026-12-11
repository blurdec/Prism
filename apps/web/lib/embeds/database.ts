import 'server-only'
import { databaseTls, runtimeDatabaseUrl } from '../supabase/database-tls'
import postgres from 'postgres'
import { readEmbedTemplate, storeEmbedTemplate, type EmbedInput, type EmbedSendInput } from './template'

type StoredDraft = Omit<EmbedInput, 'template'> & { template: ReturnType<typeof storeEmbedTemplate> }

function draftFromRow(row: StoredDraft): EmbedInput {
  return { ...row, ...readEmbedTemplate(row.template) }
}

let connection: ReturnType<typeof postgres> | undefined

function database(databaseUrl: string) {
  connection ??= postgres(runtimeDatabaseUrl(databaseUrl), {
    prepare: false,
    fetch_types: false,
    max: 2,
    max_pipeline: 1,
    idle_timeout: 15,
    connect_timeout: 2,
    queue_timeout: 2,
    query_timeout: 2,
    ssl: databaseTls(new URL(databaseUrl).hostname),
  })
  return connection
}

export async function readEmbed(databaseUrl: string, guildId: string) {
  const sql = database(databaseUrl)
  const [embed] = await sql<StoredDraft[]>`
    select guild_id as "guildId", channel_id as "channelId", template
    from prism_embeds.drafts where guild_id = ${guildId}
  `
  return embed ? draftFromRow(embed) : null
}

export async function saveEmbed(databaseUrl: string, input: EmbedInput) {
  const sql = database(databaseUrl)
  const template = storeEmbedTemplate(input)
  const [embed] = await sql<StoredDraft[]>`
    insert into prism_embeds.drafts (guild_id, channel_id, template)
    values (${input.guildId}, ${input.channelId}, ${sql.json(template)}::jsonb)
    on conflict (guild_id) do update set
      channel_id = excluded.channel_id,
      template = excluded.template,
      updated_at = now()
    returning guild_id as "guildId", channel_id as "channelId", template
  `
  if (!embed) throw new Error('Embed draft was not saved')
  return draftFromRow(embed)
}

type DeliveryRow = {
  payloadHash: string
  state: 'sending' | 'sent' | 'failed' | 'uncertain' | 'rate_limited'
  messageId: string | null
  fresh: boolean
  retryAfter: number | null
}
export type DeliveryClaim =
  | { state: 'claimed' | 'conflict' | 'sending' | 'failed' | 'uncertain' | 'invalid' }
  | { state: 'sent'; messageId: string }
  | { state: 'rate_limited'; retryAfter: number }
export type DeliveryResult = { state: 'sent'; messageId: string }
  | { state: 'failed' | 'uncertain' }
  | { state: 'rate_limited'; retryAfter: number }

export async function claimEmbedDelivery(databaseUrl: string, input: EmbedSendInput, actorId: string, payloadHash: string, allowNewDelivery: boolean): Promise<DeliveryClaim> {
  const sql = database(databaseUrl)
  if (allowNewDelivery) {
    const [row] = await sql<{ state: 'sending' }[]>`
      insert into prism_embeds.deliveries (guild_id, actor_id, request_id, payload_hash, state)
      values (${input.guildId}, ${actorId}, ${input.requestId}, ${payloadHash}, 'sending')
      on conflict (guild_id, actor_id, request_id) do update
        set state = 'sending', retry_at = null, updated_at = now()
        where prism_embeds.deliveries.state = 'rate_limited' and prism_embeds.deliveries.retry_at <= now()
          and prism_embeds.deliveries.payload_hash = excluded.payload_hash
      returning state
    `
    if (row) return { state: 'claimed' }
  }

  const [existing] = await sql<DeliveryRow[]>`
    select payload_hash as "payloadHash", state, message_id as "messageId",
      updated_at >= now() - interval '1 minute' as fresh,
      case when retry_at is null then null
        else greatest(1, ceil(extract(epoch from retry_at - now())))::int
      end as "retryAfter"
    from prism_embeds.deliveries
    where guild_id = ${input.guildId} and actor_id = ${actorId} and request_id = ${input.requestId}
  `
  if (!existing) return { state: allowNewDelivery ? 'conflict' : 'invalid' }
  if (existing.payloadHash !== payloadHash) return { state: 'conflict' }
  if (existing.state === 'sent' && existing.messageId) return { state: 'sent', messageId: existing.messageId }
  if (existing.state === 'rate_limited' && existing.retryAfter) {
    return allowNewDelivery ? { state: 'rate_limited', retryAfter: existing.retryAfter } : { state: 'invalid' }
  }
  if (existing.state === 'failed') return { state: 'failed' }
  return { state: existing.state === 'sending' && existing.fresh ? 'sending' : 'uncertain' }
}

export async function finishEmbedDelivery(
  databaseUrl: string, input: EmbedSendInput, actorId: string, result: DeliveryResult,
) {
  const sql = database(databaseUrl)
  await sql`
    update prism_embeds.deliveries set state = ${result.state},
      message_id = ${result.state === 'sent' ? result.messageId : null},
      retry_at = case when ${result.state} = 'rate_limited'
        then now() + ${result.state === 'rate_limited' ? result.retryAfter : 0}::double precision * interval '1 second'
        else null end,
      updated_at = now()
    where guild_id = ${input.guildId} and actor_id = ${actorId} and request_id = ${input.requestId} and state = 'sending'
  `
}

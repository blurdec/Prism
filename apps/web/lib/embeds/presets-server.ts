import 'server-only'
import { randomUUID } from 'node:crypto'
import { database } from '@/lib/dashboard/database'
import type { DashboardConfig } from '@/lib/dashboard/config'
import { maxEmbedPresets, type EmbedPreset, type PresetChange } from './presets'

import { readEmbedTemplate, storeEmbedTemplate } from './template'

type StoredPreset = Omit<EmbedPreset, 'template'> & { template: ReturnType<typeof storeEmbedTemplate> }

function presetFromRow(row: StoredPreset): EmbedPreset {
  return { ...row, ...readEmbedTemplate(row.template) }
}

const signal = () => AbortSignal.timeout(3_000)

export async function listEmbedPresets(config: DashboardConfig, guildId: string) {
  const presets = await database(config)<StoredPreset[]>`
    select id::text, name, template from prism_embeds.presets where guild_id = ${guildId}
    order by lower(name), id limit ${maxEmbedPresets}
  `.signal(signal())
  return presets.map(presetFromRow)
}

export async function saveEmbedPreset(config: DashboardConfig, guildId: string, change: Extract<PresetChange, { action: 'save' }>) {
  return database(config).begin(async sql => {
    await sql`select pg_advisory_xact_lock(hashtextextended(${'prism-embed-presets:' + guildId}, 0))`.signal(signal())
    const [preset] = await sql<StoredPreset[]>`
      insert into prism_embeds.presets (guild_id, id, name, template)
      select ${guildId}, ${randomUUID()}::uuid, ${change.name}, ${sql.json(storeEmbedTemplate(change))}::jsonb
      where (select count(*) from prism_embeds.presets where guild_id = ${guildId}) < ${maxEmbedPresets}
      on conflict do nothing returning id::text, name, template
    `.signal(signal())
    return preset ? presetFromRow(preset) : null
  })
}

export async function deleteEmbedPreset(config: DashboardConfig, guildId: string, id: string) {
  const [deleted] = await database(config)`
    delete from prism_embeds.presets where guild_id = ${guildId} and id = ${id}::uuid returning id
  `.signal(signal())
  return !!deleted
}

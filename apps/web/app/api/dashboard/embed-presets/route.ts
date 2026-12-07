import type { NextRequest } from 'next/server'
import { createSettingsRateLimiter } from '@/lib/dashboard/settings-request'
import { parsePresetChange } from '@/lib/embeds/presets'
import { deleteEmbedPreset, listEmbedPresets, saveEmbedPreset } from '@/lib/embeds/presets-server'
import { authorize, fail, json } from '@/lib/safety/request'
import { discordFailureResponse } from '@/lib/dashboard/discord'

export const runtime = 'nodejs'
const reads = createSettingsRateLimiter(20, 60_000, 1024)
const writes = createSettingsRateLimiter(8, 60_000, 1024)
const invalid = 'Enter a template name and valid Discord message text.'

export async function GET(request: NextRequest) {
  const auth = await authorize(request, false, reads)
  if (auth instanceof Response) return auth
  try {
    return json({ presets: await listEmbedPresets(auth.config, auth.guildId) })
  } catch (error) {
    return discordFailureResponse(error) ?? fail(502, 'Could not load custom templates.')
  }
}

export async function POST(request: NextRequest) {
  const auth = await authorize(request, true, writes, 24_000, input => parsePresetChange(input) ? null : invalid)
  if (auth instanceof Response) return auth
  const change = parsePresetChange(auth.changes)
  if (!change) return fail(400, invalid)
  try {
    if (change.action === 'delete') return (await deleteEmbedPreset(auth.config, auth.guildId, change.id))
      ? json({ deleted: true }) : fail(404, 'This template no longer exists.')
    const preset = await saveEmbedPreset(auth.config, auth.guildId, change)
    return preset ? json({ preset }, 201) : fail(409, 'Use a unique name and keep at most 20 templates per server.')
  } catch {
    return fail(502, 'Could not change the custom template.')
  }
}

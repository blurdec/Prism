import type { NextRequest } from 'next/server'
import { createSettingsRateLimiter } from '@/lib/dashboard/settings-request'
import { canUseNotificationChannel, discordFetch, listVisibleGuildChannels } from '@/lib/notifications/discord'
import { authorize, fail, json, readGuildContext } from '@/lib/safety/request'
import { assignableRoleIssues, describeRoleIssues } from '@/lib/safety/roles'
import * as db from '@/lib/community/database'
import { formCounts, listFormSubmissions, publishFormPanel, saveFormPanel } from '@/lib/community/forms-server'
import { pickerChannels, pickerRoles } from '@/lib/community/request'
import { isRecord, parseCommunityChange } from '@/lib/community/settings'
import { saveToolModule, settingsOrDefault } from '@/lib/community/tool-routes'
import { isSnowflake } from '@/types/discord'
import { discordFailureResponse } from '@/lib/dashboard/discord'

export const runtime = 'nodejs'
export const maxDuration = 30
const reads = createSettingsRateLimiter(30, 60_000, 1024)
const writes = createSettingsRateLimiter(10, 60_000, 1024)
const invalid = 'Check each form: a title, 1 to 5 questions, a button label, and a review channel when it is on.'

export async function GET(request: NextRequest) {
  const auth = await authorize(request, false, reads, 4096, undefined, 'community')
  if (auth instanceof Response) return auth
  const { config, bot, guildId, viewer } = auth
  const formId = request.nextUrl.searchParams.get('formId')
  if (formId !== null && !/^[a-z0-9]{8}$/.test(formId)) return fail(400, 'Invalid form.')
  try {
    const [context, channels, settings, counts, submissions] = await Promise.all([
      readGuildContext(bot, guildId, viewer.id), listVisibleGuildChannels(bot, guildId, viewer.id),
      db.readCommunitySettings(config, guildId).catch(() => undefined),
      formCounts(config, guildId).catch(() => null), listFormSubmissions(config, guildId, formId).catch(() => null),
    ])
    if (!context || !channels) return fail(403, 'Prism can’t see this server. Add Prism (or re-add it if it was removed), then refresh.')
    return json({
      settings: settingsOrDefault(settings).forms, databaseAvailable: settings !== undefined && counts !== null && submissions !== null,
      counts: counts ?? {}, submissions: submissions ?? [],
      channels: pickerChannels(channels, [0, 5]), roles: pickerRoles(context, guildId),
    })
  } catch (error) {
    return discordFailureResponse(error) ?? fail(502, 'Could not reach Discord or the settings database. Try again.')
  }
}

export async function PATCH(request: NextRequest) {
  const auth = await authorize(request, true, writes, 32_768, changes => parseCommunityChange(changes, 'forms') ? null : invalid, 'community')
  if (auth instanceof Response) return auth
  const change = parseCommunityChange(auth.changes, 'forms')
  if (!change || change.module !== 'forms') return fail(400, invalid)
  const { config, bot, guildId, viewer } = auth
  try {
    const stored = await db.readCommunitySettings(config, guildId)
    const context = await readGuildContext(bot, guildId, viewer.id)
    if (!context) return fail(403, 'Prism can’t see this server. Add Prism (or re-add it if it was removed), then refresh.')
    for (const form of change.settings.forms) {
      // Panel messages are recorded by Publish only; the browser cannot point a form at another message.
      const previous = stored?.forms.forms.find(item => item.id === form.id)
      form.panelChannelId = previous?.panelChannelId ?? null
      form.panelMessageId = previous?.panelMessageId ?? null
      if (form.reviewChannelId && !await canUseNotificationChannel(bot, guildId, form.reviewChannelId, viewer.id, true))
        return fail(403, `“${form.title}”: choose a review channel where you and Prism can view, send messages and embed links.`)
      if (form.approveRoleId) {
        const issues = assignableRoleIssues({ roles: context.roles, roleIds: [form.approveRoleId], guildId, botRoles: context.botRoles,
          viewer: { roles: context.viewerRoles, owner: context.owner } })
        if (issues.length) return fail(403, `“${form.title}”: ${describeRoleIssues(issues)}.`)
      }
    }
    await saveToolModule(auth, change, false)
    return json({ settings: change.settings })
  } catch {
    return fail(502, 'Could not reach Discord or the settings database. Try again.')
  }
}

const validPublish = (value: unknown) => isRecord(value) && Object.keys(value).length === 3 && value.action === 'publish'
  && typeof value.formId === 'string' && /^[a-z0-9]{8}$/.test(value.formId) && isSnowflake(value.channelId)

export async function POST(request: NextRequest) {
  const auth = await authorize(request, true, writes, 1024, changes => validPublish(changes) ? null : 'Choose a saved form and a channel.', 'community')
  if (auth instanceof Response) return auth
  const changes = auth.changes as { formId: string; channelId: string }
  const { config, bot, guildId, viewer } = auth
  try {
    const settings = await db.readCommunitySettings(config, guildId)
    const form = settings?.forms.forms.find(item => item.id === changes.formId)
    if (!form) return fail(404, 'Save the form before publishing it.')
    if (!form.enabled) return fail(409, 'Turn the form on and save before publishing it.')
    if (!await canUseNotificationChannel(bot, guildId, changes.channelId, viewer.id, true))
      return fail(403, 'Choose a channel where you and Prism can view, send messages and embed links.')
    const result = await publishFormPanel((path, init) => discordFetch(bot, path, init), form, changes.channelId)
    if (!('messageId' in result)) return fail(result.status === 429 ? 429 : 502, 'Discord did not confirm the panel. Refresh before trying again.')
    await saveFormPanel(config, guildId, form.id, changes.channelId, result.messageId)
    await db.audit(config, guildId, auth.guildName, viewer.id, 'community.form_published', { formId: form.id, channelId: changes.channelId }).catch(() => {})
    return json({ panel: { channelId: changes.channelId, messageId: result.messageId } })
  } catch {
    return fail(502, 'Could not reach Discord or the settings database. Try again.')
  }
}

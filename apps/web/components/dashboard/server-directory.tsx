import { listGuildRoles, listVisibleGuildChannels } from '@/lib/notifications/discord'
import { isSnowflake } from '@/types/discord'
import { ResourceEditor } from './resource-editor'
import { ServerDirectoryList } from './server-directory-list'

const channelTypes: Record<number, string> = { 0: 'Text', 2: 'Voice', 4: 'Category', 5: 'Announcements', 13: 'Stage', 15: 'Forum', 16: 'Media' }

export async function ServerDirectory({ guildId, viewerId, view }: { guildId: string; viewerId: string; view: 'channels' | 'roles' }) {
  const discordBotId = process.env.DISCORD_APPLICATION_ID
  const discordBotToken = process.env.DISCORD_BOT_TOKEN?.trim()
  if (!isSnowflake(discordBotId) || !discordBotToken) return <p className="muted">Prism’s Discord connection is not configured.</p>

  const config = { discordBotId, discordBotToken }
  try {
    if (view === 'roles') {
      const roles = await listGuildRoles(config, guildId)
      if (roles) return <><ResourceEditor guildId={guildId} view="roles" rows={roles.filter(role => role.id !== guildId && !role.managed)} /><ServerDirectoryList label="roles" rows={roles.map(role => ({
        id: role.id, name: role.name, type: role.managed ? 'Managed by Discord or an integration' : 'Server role',
      }))} /></>
    } else {
      const [channels, roles] = await Promise.all([
        listVisibleGuildChannels(config, guildId, viewerId, true), listGuildRoles(config, guildId).catch(() => null),
      ])
      if (channels) return <><ResourceEditor guildId={guildId} view="channels" rows={channels} roles={roles?.filter(role => !role.managed) ?? []} /><ServerDirectoryList label="channels" rows={channels.map(channel => ({
        id: channel.id, name: channel.name, type: channelTypes[channel.type] ?? 'Channel',
        href: channel.type === 4 ? undefined : `https://discord.com/channels/${guildId}/${channel.id}`,
      }))} /></>
    }
  } catch {
    return <p role="alert" className="text-rose-200">Discord did not return the directory. Reload to try again.</p>
  }
  return <p className="muted">Prism could not access this server. Check that it is installed and can view the server.</p>
}

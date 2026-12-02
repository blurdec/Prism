import 'server-only'
import { isSnowflake } from '../../types/discord'
export { isSnowflake } from '../../types/discord'

export const DASHBOARD_PATH = '/dashboard'
export const DISCORD_AUTH_PATH = '/api/auth/discord'
export const DISCORD_CALLBACK_PATH = '/api/auth/callback'
const discordAuthorizeUrl = 'https://discord.com/oauth2/authorize'

export function discordOAuthConfig() {
  const clientId = process.env.DISCORD_APPLICATION_ID
  const clientSecret = process.env.DISCORD_CLIENT_SECRET
  const redirectUri = process.env.DISCORD_REDIRECT_URI
  const sessionSecret = process.env.DASHBOARD_SESSION_SECRET
  if (!isSnowflake(clientId) || !clientSecret || !redirectUri || !sessionSecret) return null
  if (!/^[a-f\d]{64}$/i.test(sessionSecret)) return null

  try {
    const callback = new URL(redirectUri)
    const localHttp = callback.protocol === 'http:' && ['localhost', '127.0.0.1', '[::1]'].includes(callback.hostname)
    if ((!localHttp && callback.protocol !== 'https:') || callback.pathname !== DISCORD_CALLBACK_PATH
      || callback.search || callback.hash || callback.username || callback.password) return null
    return { clientId, clientSecret, redirectUri, origin: callback.origin, secure: !localHttp, sessionSecret }
  } catch {
    return null
  }
}

export type DiscordOAuthConfig = NonNullable<ReturnType<typeof discordOAuthConfig>>

export function dashboardConfig(auth = discordOAuthConfig()) {
  const databaseUrl = process.env.SUPABASE_DATABASE_URL
  if (!auth || !databaseUrl) return null

  try {
    const database = new URL(databaseUrl)
    if (!['postgres:', 'postgresql:'].includes(database.protocol) || !database.hostname || !database.password) return null
    return { ...auth, databaseUrl }
  } catch {
    return null
  }
}

export type DashboardConfig = NonNullable<ReturnType<typeof dashboardConfig>>

export function discordAuthorizationUrl(config: DiscordOAuthConfig, state: string, challenge: string) {
  const url = new URL(discordAuthorizeUrl)
  url.search = new URLSearchParams({
    client_id: config.clientId,
    response_type: 'code',
    redirect_uri: config.redirectUri,
    scope: 'identify guilds',
    state,
    code_challenge: challenge,
    code_challenge_method: 'S256',
  }).toString()
  return url
}

export function discordBotInviteUrl() {
  return isSnowflake(process.env.DISCORD_APPLICATION_ID) ? '/invite' : null
}

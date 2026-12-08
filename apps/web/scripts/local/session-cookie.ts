// Prints a signed-in dashboard cookie for local runs (Cookie header form). Uses the same env as the app.
import { discordOAuthConfig } from '../../lib/dashboard/config'
import { cookieName, nowSeconds, seal } from '../../lib/dashboard/session'

const auth = discordOAuthConfig()
if (!auth) throw new Error('Set DISCORD_APPLICATION_ID, DISCORD_CLIENT_SECRET, DISCORD_REDIRECT_URI and DASHBOARD_SESSION_SECRET first.')
process.stdout.write(cookieName(auth, 'session') + '=' + seal(auth, 'session', { accessToken: 'fake-user-token', expiresAt: nowSeconds() + 7 * 86_400 }))

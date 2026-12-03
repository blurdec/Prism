import 'server-only'

export function readSupportInvite() {
  const invite = process.env.PRISM_SUPPORT_DISCORD_URL?.trim() || process.env.NEON_SUPPORT_DISCORD_URL?.trim()
  if (!invite) return null

  try {
    const url = new URL(invite)
    if (url.protocol !== 'https:' || url.username || url.password || url.port || url.search || url.hash) return null
    const validPath = (url.hostname === 'discord.gg' && /^\/[a-z\d_-]+\/?$/i.test(url.pathname))
      || (url.hostname === 'discord.com' && /^\/invite\/[a-z\d_-]+\/?$/i.test(url.pathname))
    return validPath ? url.href : null
  } catch {
    return null
  }
}

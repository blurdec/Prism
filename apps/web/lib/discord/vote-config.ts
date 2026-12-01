import { isSnowflake } from '@/types/discord'

export function configuredVoteUrl(value: string | undefined, applicationId: string | undefined): string | null {
  if (!value?.trim() || !isSnowflake(applicationId)) return null

  try {
    const url = new URL(value.trim())
    if (url.origin !== 'https://top.gg' || url.username || url.password || url.search || url.hash) return null
    const listing = url.pathname.match(/^\/bot\/(\d+)\/?(?:vote\/?)?$/)
    if (listing?.[1] !== applicationId) return null
    return `https://top.gg/bot/${applicationId}/vote`
  } catch {
    return null
  }
}

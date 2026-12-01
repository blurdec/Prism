import 'server-only'
import { configuredVoteUrl } from './vote-config'

export function readVoteUrl() {
  return configuredVoteUrl(process.env.PRISM_TOP_GG_URL, process.env.DISCORD_APPLICATION_ID)
}

const snowflake = /^\d{17,20}$/

function idList(value: string | undefined) {
  return new Set(value?.split(',').map(id => id.trim()).filter(Boolean) ?? [])
}

/** Validates the Member Worker environment once at startup, so a bad value fails with a clear message. */
export function readMemberConfig(env: NodeJS.ProcessEnv) {
  const token = env.DISCORD_BOT_TOKEN?.trim()
  if (!token || /\s/.test(token)) throw new Error('Set DISCORD_BOT_TOKEN in the Member Worker environment.')
  const relaySecret = env.PRISM_MEMBER_EVENTS_TOKEN?.trim()
  if (!relaySecret || relaySecret.length < 32) throw new Error('Set PRISM_MEMBER_EVENTS_TOKEN to the relay token from Vercel (at least 32 characters).')
  let origin: URL
  try {
    origin = new URL(env.PRISM_MEMBER_EVENTS_ORIGIN?.trim() ?? '')
  } catch {
    throw new Error('Set PRISM_MEMBER_EVENTS_ORIGIN to the Prism website origin, such as https://example.com.')
  }
  if (origin.protocol !== 'https:' || origin.username || origin.password) throw new Error('PRISM_MEMBER_EVENTS_ORIGIN must be an HTTPS origin without credentials.')
  // Guilds whose joins and departures the Rust worker handles instead.
  const rustMemberGuilds = idList(env.PRISM_RUST_MEMBER_GUILD_IDS)
  if ([...rustMemberGuilds].some(id => !snowflake.test(id))) throw new Error('PRISM_RUST_MEMBER_GUILD_IDS must be comma-separated Discord server IDs.')
  const flag = env.PRISM_MEMBER_MESSAGE_CONTENT?.trim()
  if (flag && flag !== 'true' && flag !== 'false') throw new Error('Set PRISM_MEMBER_MESSAGE_CONTENT to true or false.')
  return { token, relaySecret, origin: origin.origin, rustMemberGuilds, messageContent: flag === 'true' }
}

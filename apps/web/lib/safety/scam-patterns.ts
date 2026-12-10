// Discord AutoMod rule "Prism · Scam links": fake Nitro and Steam gift links and look-alike Discord/Steam domains.
// Patterns use the Rust regex syntax Discord runs (no look-around); `(?i)` makes them case-insensitive.
// Discord limits: 10 patterns of up to 260 characters, 1000 keywords of up to 60 characters, 100 allowed words.

export const scamRegexPatterns = [
  // "free nitro", "claim your nitro", "nitro gift for you"
  String.raw`(?i)\b(free|claim|get|gift(ed)?)\W{1,3}(your\W{1,3})?(discord\W{1,3})?nitro\b`,
  String.raw`(?i)\bnitro\W{1,3}(gift|giveaway|drop)s?\W{1,3}(for|to)\W{1,3}(you|everyone|all)\b`,
  // Fake gift domains: discord-gift.com, dlscordnitro.ru, discordgifts.site ...
  String.raw`(?i)\bd[il1]s[ck]{1,2}[o0]r[dcl]{1,2}\W?(gifts?|nitro|promos?|drops?|airdrops?)\.[a-z]{2,}`,
  // Look-alike spellings of discord followed by a domain ending
  String.raw`(?i)\b(dlscord|d1scord|disc0rd|dicsord|discrod|discorcl|discordd|dscord|disocrd|diiscord|discordapp-?gift|dlscordapp)\.[a-z]{2,}`,
  // Look-alike spellings of steamcommunity / steampowered
  String.raw`(?i)\b(steamcommunlty|stearncommunity|steamcomrnunity|steancommunity|steamcommnuity|steamcommunitty|steamcommuntiy|stemcommunity|steamcomunity|steamcommunity-?(gift|trade)s?|stearnpowered|steampovvered)\.[a-z]{2,}`,
  // "free steam gift / skins" with a link
  String.raw`(?i)\b(free|gift)\W{1,3}(steam|cs2?|csgo)\W{1,3}(gift|skins?|items?|card)s?\b.{0,80}https?://`,
] as const

export const scamKeywords = ['*free-nitro*', '*nitro-gift*', '*nitrogift*', '*discord-gift*', '*discordgift*', '*gift-discord*', '*steam-gift*', '*steamgift*'] as const

/** Real Discord and Steam addresses never trigger the rule. */
export const scamAllowList = ['discord.com', 'discord.gg', 'discord.gift', 'discordapp.com', 'discordapp.net', 'discord.media', 'discordstatus.com',
  'steamcommunity.com', 'steampowered.com', 'store.steampowered.com', 'help.steampowered.com'] as const

export const scamTimeouts = [0, 10, 60, 1440, 10080] as const

/** Same matching in JavaScript, for tests and the dashboard preview. */
export function looksLikeScam(text: string) {
  const allowed = scamAllowList.reduce((value, domain) => value.replaceAll(new RegExp(domain.replaceAll('.', '\\.'), 'gi'), ' '), text)
  return scamRegexPatterns.some(pattern => new RegExp(pattern.replace('(?i)', ''), 'i').test(allowed))
    || scamKeywords.some(keyword => allowed.toLowerCase().includes(keyword.replaceAll('*', '')))
}

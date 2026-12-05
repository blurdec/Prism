import { readFile } from 'node:fs/promises'

const bot = process.env.DISCORD_BOT_TOKEN?.trim()
const app = process.env.DISCORD_APPLICATION_ID
const path = 'https://discord.com/api/v10'
const iconNames = ['stop', 'previous', 'pause', 'resume', 'skip', 'shuffle']
if (!bot || !app || !/^[1-9]\d{16,19}$/.test(app)) throw new Error('Set DISCORD_BOT_TOKEN and DISCORD_APPLICATION_ID.')

async function discord(endpoint, image) {
  const response = await fetch(path + endpoint, {
    method: image ? 'POST' : 'GET', headers: { Authorization: 'Bot ' + bot, 'Content-Type': 'application/json' },
    ...(image && { body: JSON.stringify(image) }), signal: AbortSignal.timeout(10_000), redirect: 'error',
  })
  if (!response.ok) throw new Error(`Discord rejected the icon request (HTTP ${response.status}).`)
  return response.json()
}

const account = await discord('/applications/@me')
if (account.id !== app) throw new Error('The bot token belongs to a different Discord application.')
const endpoint = `/applications/${app}/emojis`
const result = await discord(endpoint)
if (!Array.isArray(result.items)) throw new Error('Unexpected Discord icon list.')
const pairs = []
for (const key of iconNames) {
  const name = 'prism_' + key
  let icon = result.items.find(item => item.name === name)
  if (!icon) {
    const data = await readFile(new URL(`./music-icons/${key}.png`, import.meta.url))
    icon = await discord(endpoint, { name, image: 'data:image/png;base64,' + data.toString('base64') })
  }
  if (!/^[1-9]\d{16,19}$/.test(icon.id)) throw new Error(`Discord did not return the ID for ${name}.`)
  pairs.push(`${key}=${icon.id}`)
}
console.log('PRISM_MUSIC_ICON_IDS=' + pairs.join(','))

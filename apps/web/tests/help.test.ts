import assert from 'node:assert/strict'
import { generateKeyPairSync, sign } from 'node:crypto'
import { test } from 'node:test'
import { handleInteraction } from '../lib/discord/handler'
import { fallbackCommands, FLAT_LIMIT, HELP_MENU_ID, helpMessage, readRegisteredCommands } from '../lib/discord/help'
import { globalCommands, globalCommandsMatch } from '../lib/discord/global-commands'

const listed = readRegisteredCommands([
  { id: '110000000000000001', name: 'help', type: 1, description: 'Show the Prism command list' },
  { id: '110000000000000002', name: 'play', type: 1, description: 'Play a song' },
  { id: '110000000000000003', name: 'ticket', type: 1, description: 'Tickets', options: [{ type: 1, name: 'open', description: 'Open a ticket' }, { type: 1, name: 'close', description: 'Close it' }] },
  { id: '110000000000000004', name: 'rules', type: 1, description: 'Read the rules' },
  { id: '110000000000000005', name: 'Report', type: 3, description: '' },
])
// Past FLAT_LIMIT lines /help switches to categories: pad the list with server commands.
const many = [...listed, ...readRegisteredCommands(Array.from({ length: FLAT_LIMIT }, (_, index) =>
  ({ id: `1200000000000000${String(index).padStart(2, '0')}`, name: `extra-${index}`, type: 1, description: 'Extra' })))]
const links = { dashboard: 'https://prism.test/dashboard/1', commands: 'https://prism.test/commands', support: null }

test('reads slash commands only, with subcommands and ids', () => {
  assert.deepEqual(listed.map(command => command.name), ['help', 'play', 'ticket', 'rules'])
  assert.deepEqual(listed[2]!.subcommands.map(sub => sub.name), ['open', 'close'])
})

test('a short command list is one plain list without a category menu', () => {
  const body = helpMessage({ locale: 'en', commands: listed, links, live: true })
  const text = body.embeds![0]!.description!
  assert.match(text, /<\/play:110000000000000002> — Play a song/)
  assert.match(text, /<\/ticket open:110000000000000003> — Open a private support channel[\s\S]*<\/ticket close:110000000000000003> — Close the ticket/)
  assert.match(text, /<\/rules:110000000000000004> — Read the rules/)
  assert.match(text, /view=tickets/)
  assert.equal(body.components!.length, 1)
  assert.ok(body.components![0]!.components.every(button => button.type === 2 && button.style === 5))
})

test('a long list is grouped by category with a menu', () => {
  const body = helpMessage({ locale: 'en', commands: many, links, live: true })
  const text = body.embeds![0]!.description!
  assert.match(text, /<\/play:110000000000000002>\n-# Music/)
  // A command with subcommands is only clickable when the mention names one.
  assert.match(text, /<\/ticket open:110000000000000003>/)
  assert.match(text, /<\/rules:110000000000000004>.*\n-# Server commands/)
  assert.doesNotMatch(text, /\/balance|\/warn/)
  const menu = body.components![0]!.components[0]!
  assert.ok(menu.type === 3 && menu.custom_id === HELP_MENU_ID)
  assert.deepEqual(menu.options.map(option => option.value), ['home', 'music', 'tickets', 'custom', 'prism'])
  assert.ok(body.components![1]!.components.every(button => button.type === 2 && button.style === 5))
})

test('a category shows every command and subcommand, in Thai when asked', () => {
  const body = helpMessage({ locale: 'th', commands: many, links, live: true, view: 'tickets' })
  const embed = body.embeds![0]!
  assert.equal(embed.title, 'ทิกเก็ต')
  assert.match(embed.description!, /<\/ticket open:110000000000000003> — เปิดห้องช่วยเหลือ/)
  assert.match(embed.description!, /\`\/ticket open\`/)
  assert.match(embed.description!, /view=tickets/)
  assert.equal((body.components![0]!.components[0] as { options: { value: string; default?: boolean }[] }).options.find(option => option.default)?.value, 'tickets')
})

test('without Discord’s list it shows names, not broken mentions', () => {
  const body = helpMessage({ locale: 'en', commands: fallbackCommands, links, live: false })
  assert.match(body.embeds![0]!.description!, /`\/play`/)
  assert.doesNotMatch(body.embeds![0]!.description!, /<\//)
  assert.match(body.embeds![0]!.footer!.text, /couldn’t be read/)
})

test('detects an outdated global command set (another bot’s name in /help)', () => {
  assert.equal(globalCommandsMatch(globalCommands), true)
  assert.equal(globalCommandsMatch(globalCommands.map(command => command.name === 'help' ? { ...command, description: 'Show the old bot’s command help' } : command)), false)
  assert.equal(globalCommandsMatch([...globalCommands, { name: 'old-status', description: 'x' }]), false)
  // A changed option limit or context is a change too, or Discord keeps the old definition.
  const withLimit = (max: number) => globalCommands.map(command => command.name !== 'poll' ? command
    : { ...command, options: command.options!.map(option => option.name === 'hours' ? { ...option, max_value: max } : option) })
  assert.equal(globalCommandsMatch(withLimit(24)), false)
  assert.equal(globalCommandsMatch(withLimit(768)), true)
  assert.equal(globalCommandsMatch(globalCommands.map(command => command.name === 'roll' ? { ...command, contexts: [0, 1] } : command)), false)
  assert.equal(globalCommandsMatch(globalCommands.map(command => command.name === 'roll' ? { ...command, contexts: undefined } : command)), false)
})

const { publicKey, privateKey } = generateKeyPairSync('ed25519')
const publicKeyHex = publicKey.export({ format: 'der', type: 'spki' }).subarray(-32).toString('hex')
const timestamp = Math.floor(Date.now() / 1000)
function request(payload: unknown) {
  const body = JSON.stringify(payload)
  const signature = sign(null, Buffer.from(String(timestamp) + body), privateKey).toString('hex')
  return new Request('https://example.com/api/discord/interactions', { method: 'POST', body,
    headers: { 'x-signature-ed25519': signature, 'x-signature-timestamp': String(timestamp) } })
}

test('/help defers privately, then edits in the embed; the menu redraws the same message', async () => {
  const scheduled: (() => Promise<void>)[] = []
  const edits: unknown[] = []
  const views: (string | null)[] = []
  const options = {
    publicKeyHex, applicationId: '123', now: () => timestamp * 1000,
    schedule: (job: () => Promise<void>) => { scheduled.push(job) },
    edit: async (_target: unknown, body: unknown) => { edits.push(body) },
    help: async (_payload: Record<string, unknown>, view: string | null, locale: 'th' | 'en') => {
      views.push(view)
      return helpMessage({ locale, commands: listed, links, live: true, view })
    },
  }
  const base = { id: '101', application_id: '123', token: 'token_a', guild_id: '1100000000000000001', locale: 'en-US' }
  const first = await handleInteraction(request({ ...base, type: 2, data: { type: 1, name: 'help' } }), options)
  assert.deepEqual(await first.json(), { type: 5, data: { flags: 64 } })
  await scheduled.shift()!()
  assert.equal((edits[0] as { embeds: unknown[] }).embeds.length, 1)

  const pick = await handleInteraction(request({ ...base, type: 3, data: { custom_id: HELP_MENU_ID, component_type: 3, values: ['music'] } }), options)
  assert.deepEqual(await pick.json(), { type: 6 })
  await scheduled.shift()!()
  const home = await handleInteraction(request({ ...base, type: 3, data: { custom_id: HELP_MENU_ID, component_type: 3, values: ['home'] } }), options)
  assert.deepEqual(await home.json(), { type: 6 })
  await scheduled.shift()!()
  assert.deepEqual(views, [null, 'music', null])
})

test('/help without the bot configured still answers with the text list', async () => {
  const response = await handleInteraction(request({ id: '101', application_id: '123', token: 'token_a', type: 2, data: { type: 1, name: 'help' } }),
    { publicKeyHex, applicationId: '123', now: () => timestamp * 1000, schedule: () => {}, edit: async () => {} })
  const json = await response.json()
  assert.equal(json.type, 4)
  assert.match(json.data.content, /\/play/)
})

test('everyday commands answer straight away, and any server command keeps the command list current', async () => {
  const scheduled: (() => Promise<void>)[] = []
  const kept: string[] = []
  const options = {
    publicKeyHex, applicationId: '123', now: () => timestamp * 1000,
    schedule: (job: () => Promise<void>) => { scheduled.push(job) }, edit: async () => {},
    keepCommands: async (guildId: string) => { kept.push(guildId) },
  }
  const member = { user: { id: '200000000000000001', username: 'ari', avatar: null }, roles: [] }
  const reply = await handleInteraction(request({ id: '102', application_id: '123', token: 'token_b', guild_id: '1100000000000000001', locale: 'en-US', member,
    type: 2, data: { type: 1, name: 'roll', options: [{ name: 'sides', value: 6 }] } }), options)
  const body = await reply.json() as { type: number; data: { content: string } }
  assert.equal(body.type, 4)
  assert.match(body.data.content, /^🎲 Rolled 1d6: \*\*[1-6]\*\*$/)
  await scheduled.shift()!()
  assert.deepEqual(kept, ['1100000000000000001'])
})

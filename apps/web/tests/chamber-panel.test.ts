import assert from 'node:assert/strict'
import test from 'node:test'
import { changeOverwrites, chamberModal, chamberModalValue, chamberPanelPayload, parseChamberAction, selectedUser } from '../lib/community/chamber-panel'
import { permissionBits as p } from '../lib/discord/permissions'
import { handleInteraction } from '../lib/discord/handler'

const guild = '100000000000000001', owner = '100000000000000002', bot = '100000000000000003', other = '100000000000000004'
const find = (list: { id: string; allow: string; deny: string }[], id: string) => list.find(item => item.id === id)

test('chamber panel ids parse only known actions', () => {
  assert.equal(parseChamberAction('prism:chamber:lock'), 'lock')
  assert.equal(parseChamberAction('prism:chamber:limit-submit'), 'limit-submit')
  assert.equal(parseChamberAction('prism:chamber:delete'), null)
  assert.equal(parseChamberAction('prism:music:lock'), null)
})

test('the panel is a Components V2 message with buttons and member menus', () => {
  const panel = chamberPanelPayload(owner)
  assert.equal(panel.flags, 32768)
  const ids = JSON.stringify(panel).match(/prism:chamber:[a-z-]+/g)
  assert.deepEqual(ids, ['prism:chamber:rename', 'prism:chamber:limit', 'prism:chamber:claim', 'prism:chamber:lock', 'prism:chamber:unlock',
    'prism:chamber:hide', 'prism:chamber:show', 'prism:chamber:kick', 'prism:chamber:transfer'])
  assert.deepEqual(panel.allowed_mentions, { users: [owner] })
})

test('modal values and selected members are read safely', () => {
  assert.equal(chamberModal('limit').custom_id, 'prism:chamber:limit-submit')
  assert.equal(chamberModalValue({ components: [{ type: 18, component: { type: 4, custom_id: 'value', value: '  5 ' } }] }), '5')
  assert.equal(chamberModalValue({ components: [{ type: 1, components: [{ custom_id: 'value', value: 'Chill' }] }] }), 'Chill')
  assert.equal(chamberModalValue({}), '')
  assert.equal(selectedUser({ values: [other] }), other)
  assert.equal(selectedUser({ values: ['x'] }), null)
  assert.equal(selectedUser({ values: [other, owner] }), null)
})

test('lock and hide keep each other, and the owner and Prism always keep access', () => {
  let list = changeOverwrites([], guild, owner, bot, { kind: 'lock' })
  assert.equal(BigInt(find(list, guild)!.deny), p.CONNECT)
  list = changeOverwrites(list, guild, owner, bot, { kind: 'hide' })
  assert.equal(BigInt(find(list, guild)!.deny), p.CONNECT | p.VIEW_CHANNEL)
  list = changeOverwrites(list, guild, owner, bot, { kind: 'unlock' })
  assert.equal(BigInt(find(list, guild)!.deny), p.VIEW_CHANNEL)
  list = changeOverwrites(list, guild, owner, bot, { kind: 'show' })
  assert.equal(find(list, guild), undefined, 'an empty @everyone overwrite is removed')
  assert.equal(BigInt(find(list, owner)!.allow) & (p.CONNECT | p.VIEW_CHANNEL), p.CONNECT | p.VIEW_CHANNEL)
  assert.ok(BigInt(find(list, bot)!.allow) & p.MOVE_MEMBERS)
})

test('blocking denies Connect, and a new owner replaces the old one', () => {
  let list = changeOverwrites([{ id: other, type: 1, allow: String(p.CONNECT), deny: '0' }], guild, owner, bot, { kind: 'block', userId: other })
  assert.equal(BigInt(find(list, other)!.deny), p.CONNECT)
  assert.equal(find(list, other)!.allow, '0')
  list = changeOverwrites(list, guild, owner, bot, { kind: 'owner', from: owner, to: other })
  assert.equal(find(list, owner), undefined)
  assert.equal(BigInt(find(list, other)!.allow), p.CONNECT | p.VIEW_CHANNEL)
  assert.equal(find(list, other)!.deny, '0')
})

test('garbage overwrites from Discord are ignored', () => {
  const list = changeOverwrites([{ id: 'bad', type: 0, allow: '1', deny: '0' }, null, 'x'], guild, owner, bot, { kind: 'lock' })
  assert.deepEqual(list.map(item => item.id).sort(), [guild, owner, bot].sort())
})

test('the rename button opens a modal without waiting for the database', async () => {
  const { generateKeyPairSync, sign } = await import('node:crypto')
  const { publicKey, privateKey } = generateKeyPairSync('ed25519')
  const publicKeyHex = publicKey.export({ format: 'der', type: 'spki' }).subarray(-32).toString('hex')
  const body = JSON.stringify({ type: 3, id: '1', application_id: '2', token: 't', guild_id: guild, channel_id: other,
    member: { user: { id: owner }, roles: [], permissions: '0' }, data: { custom_id: 'prism:chamber:rename', component_type: 2 } })
  const timestamp = String(Math.floor(Date.now() / 1000))
  const signature = sign(null, Buffer.from(timestamp + body), privateKey).toString('hex')
  const request = new Request('https://example.test', { method: 'POST', body,
    headers: { 'x-signature-ed25519': signature, 'x-signature-timestamp': timestamp } })
  const response = await handleInteraction(request, { publicKeyHex, applicationId: '2', schedule: () => {}, edit: async () => {} } as never)
  const reply = await response.json()
  assert.equal(reply.type, 9)
  assert.equal(reply.data.custom_id, 'prism:chamber:rename-submit')
})

test('the “why verify” button answers with the server’s text, privately', async () => {
  const { generateKeyPairSync, sign } = await import('node:crypto')
  const { publicKey, privateKey } = generateKeyPairSync('ed25519')
  const publicKeyHex = publicKey.export({ format: 'der', type: 'spki' }).subarray(-32).toString('hex')
  const body = JSON.stringify({ type: 3, id: '1', application_id: '2', token: 't', guild_id: guild, channel_id: other,
    member: { user: { id: owner }, roles: [], permissions: '0' }, data: { custom_id: 'prism:verify:why', component_type: 2 } })
  const timestamp = String(Math.floor(Date.now() / 1000))
  const signature = sign(null, Buffer.from(timestamp + body), privateKey).toString('hex')
  const request = new Request('https://example.test', { method: 'POST', body, headers: { 'x-signature-ed25519': signature, 'x-signature-timestamp': timestamp } })
  const jobs: (() => Promise<void>)[] = []
  const edits: unknown[] = []
  const response = await handleInteraction(request, { publicKeyHex, applicationId: '2', schedule: (job: () => Promise<void>) => { jobs.push(job) },
    edit: async (_: unknown, message: unknown) => { edits.push(message) }, verificationText: async () => ({ why: 'กันบอท', success: '' }) } as never)
  assert.deepEqual(await response.json(), { type: 5, data: { flags: 64 } })
  await Promise.all(jobs.map(job => job()))
  assert.deepEqual(edits, [{ content: 'กันบอท', allowed_mentions: { parse: [] } }])
})

test('the registered /voice command exposes ownership and visibility controls', async () => {
  const { toShortCommands } = await import('../lib/discord/short-commands')
  const { toolCommands } = await import('../lib/community/tools')
  const { defaultCommunity } = await import('../lib/community/settings')
  const settings = defaultCommunity()
  settings.chambers.enabled = true
  const command = toShortCommands(toolCommands(settings)).find(command => command.name === 'voice')
  assert.deepEqual(command?.options?.map(option => option.name), ['name', 'limit', 'lock', 'unlock', 'claim', 'transfer', 'hide', 'show'])
  const member = command?.options?.find(option => option.name === 'transfer')?.options?.[0]
  assert.equal(member?.type, 6)
  assert.equal(member?.required, true)
})

test('transferring a Chamber preserves the previous owner’s unrelated permissions', () => {
  const list = changeOverwrites([
    { id: owner, type: 1, allow: String(p.VIEW_CHANNEL | p.CONNECT | p.SEND_MESSAGES), deny: String(p.ATTACH_FILES) },
    { id: guild, type: 0, allow: '0', deny: String(p.VIEW_CHANNEL | p.CONNECT) },
  ], guild, owner, bot, { kind: 'owner', from: owner, to: other })
  assert.deepEqual(find(list, owner), { id: owner, type: 1, allow: String(p.SEND_MESSAGES), deny: String(p.ATTACH_FILES) })
  assert.equal(find(list, guild)?.deny, String(p.VIEW_CHANNEL | p.CONNECT))
})

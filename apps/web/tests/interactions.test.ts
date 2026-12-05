import assert from 'node:assert/strict'
import { generateKeyPairSync, sign } from 'node:crypto'
import { test } from 'node:test'
import { handleInteraction } from '../lib/discord/handler'
import { editOriginal } from '../lib/discord/follow-up'

const { publicKey, privateKey } = generateKeyPairSync('ed25519')
const publicKeyHex = publicKey.export({ format: 'der', type: 'spki' }).subarray(-32).toString('hex')
const timestamp = Math.floor(Date.now() / 1000)
const command = { id: '101', application_id: '123', token: 'token_a', type: 2, data: { type: 1, name: 'prism-status' } }
const cases = [
  ['PING', '{"type":1}', 200, 1],
  ['malformed JSON', '{', 400, undefined],
  ['invalid payload', '{"type":2}', 400, undefined],
  ['unknown type', '{"type":100}', 400, undefined],
  ['unsupported modal', JSON.stringify({ ...command, type: 5, data: { custom_id: 'unknown', components: [] } }), 200, 4],
  ['unsupported button', JSON.stringify({ ...command, type: 3, data: { custom_id: 'unknown', component_type: 2 } }), 200, 4],
  ['autocomplete', JSON.stringify({ ...command, type: 4 }), 200, 8],
] as const

function makeRequest(body: string, time = timestamp, sentBody = body, length?: number) {
  const signature = sign(null, Buffer.from(String(time) + body), privateKey).toString('hex')
  const headers = new Headers({ 'x-signature-ed25519': signature, 'x-signature-timestamp': String(time) })
  if (length !== undefined) headers.set('content-length', String(length))
  return new Request('https://example.com/api/discord/interactions', { method: 'POST', headers, body: sentBody })
}

function context() {
  const scheduled: (() => Promise<void>)[] = []
  const edits: unknown[] = []
  return {
    scheduled, edits,
    options: {
      publicKeyHex, applicationId: '123', now: () => timestamp * 1000,
      schedule: (job: () => Promise<void>) => { scheduled.push(job) },
      edit: async (target: unknown, body: unknown) => { edits.push([target, body]) },
    },
  }
}

for (const [name, payload, status, type] of cases) {
  test(name, async () => {
    const c = context()
    const response = await handleInteraction(makeRequest(payload), c.options)
    assert.equal(response.status, status)
    assert.equal((await response.json()).type, type)
    assert.equal(c.scheduled.length, 0)
  })
}

test('verifies exact bytes, rejects missing or expired signatures and wrong app', async () => {
  const { options } = context()
  const ping = '{"type":1}'
  for (const request of [
    makeRequest(ping, timestamp, ping + '\n'),
    makeRequest(ping, timestamp - 301),
    makeRequest(ping, timestamp + 31),
    new Request('https://example.com', { method: 'POST', body: ping }),
    makeRequest(JSON.stringify({ ...command, application_id: '999' })),
  ]) {
    assert.equal((await handleInteraction(request, options)).status, 401)
  }
})

test('rejects oversized requests with or without content-length', async () => {
  const { options } = context()
  const body = ' '.repeat(256 * 1024 + 1)
  for (const length of [undefined, body.length]) {
    assert.equal((await handleInteraction(makeRequest(body, timestamp, body, length), options)).status, 413)
  }
})

test('defer is available before I/O and retries use the same edit target', async () => {
  const { options, scheduled, edits } = context()
  for (let i = 0; i < 2; i++) {
    const response = await handleInteraction(makeRequest(JSON.stringify(command)), options)
    assert.deepEqual(await response.json(), { type: 5, data: { flags: 64 } })
  }
  assert.equal(edits.length, 0)
  await Promise.all(scheduled.map(job => job()))
  assert.deepEqual(edits[0], edits[1])
  assert.deepEqual((edits[0] as [unknown, { allowed_mentions: unknown }])[1].allowed_mentions, { parse: [] })
})

test('refresh button defers update and edits the original response', async () => {
  const { options, scheduled, edits } = context()
  const response = await handleInteraction(makeRequest(JSON.stringify({
    ...command, type: 3, data: { component_type: 2, custom_id: 'neon:status:refresh' },
  })), options)
  assert.deepEqual(await response.json(), { type: 6 })
  assert.equal(edits.length, 0)
  await scheduled[0]!()
  assert.equal(edits.length, 1)
})

test('signed Discord interactions use the invoker language with safe mentions', async () => {
  const { options, scheduled, edits } = context()
  const response = await handleInteraction(makeRequest(JSON.stringify({ ...command, locale: 'en-US' })), options)
  assert.equal((await response.json()).type, 5)
  await scheduled[0]!()
  const message = (edits[0] as [unknown, { content: string; allowed_mentions: unknown }])[1]
  assert.equal(message.content, 'Prism received the interaction and replied through the Discord API.')
  assert.deepEqual(message.allowed_mentions, { parse: [] })

  const form = await handleInteraction(makeRequest(JSON.stringify({
    ...command, locale: 'en-GB', type: 3, data: { component_type: 2, custom_id: 'neon:status:open-modal' },
  })), options)
  assert.equal((await form.json()).data.title, 'Test the Prism form')
})

test('honors Discord retry-after and retries the identical PATCH', async () => {
  const calls: [string, RequestInit | undefined][] = []
  const delays: number[] = []
  await editOriginal({ applicationId: '123', token: 'token_a', receivedAt: Date.now() },
    { content: 'ok', allowed_mentions: { parse: [] } }, {
      fetch: async (url, options) => {
        calls.push([String(url), options])
        return calls.length === 1
          ? Response.json({ retry_after: 0.05 }, { status: 429 })
          : Response.json({ id: '1' })
      },
      sleep: async ms => { delays.push(ms) },
    })
  assert.equal(calls.length, 2)
  assert.equal(calls[0]?.[1]?.method, 'PATCH')
  assert.equal(calls[0]?.[1]?.body, calls[1]?.[1]?.body)
  assert.deepEqual(delays, [50])
})

test('does not retry permanent Discord errors', async () => {
  let calls = 0
  await assert.rejects(editOriginal({ applicationId: '123', token: 'token_a', receivedAt: Date.now() },
    { content: 'ok', allowed_mentions: { parse: [] } }, {
      fetch: async () => { calls++; return new Response(null, { status: 404 }) },
      sleep: async () => { throw new Error('Permanent errors must not be retried') },
    }), /404/)
  assert.equal(calls, 1)
})

test('opens a modal as the initial response and validates the modal submission', async () => {
  const { options, scheduled } = context()
  const open = await handleInteraction(makeRequest(JSON.stringify({
    ...command, type: 3, data: { component_type: 2, custom_id: 'neon:status:open-modal' },
  })), options)
  const modal = await open.json()
  assert.equal(modal.type, 9)
  const submit = await handleInteraction(makeRequest(JSON.stringify({
    ...command, type: 5, data: { custom_id: modal.data.custom_id, components: [
      { type: 18, component: { type: 4, custom_id: 'confirmation', value: 'Prism' } },
    ] },
  })), options)
  const confirmation = await submit.json()
  assert.equal(confirmation.type, 4)
  assert.match(confirmation.data.content, /สำเร็จ/)
  assert.deepEqual(confirmation.data.allowed_mentions, { parse: [] })
  assert.equal(scheduled.length, 0)
})

test('legacy status command and open modals survive the Prism rebrand', async () => {
  const { options } = context()
  const legacy = { ...command, data: { ...command.data, name: 'neon-status' } }
  const reply = await handleInteraction(makeRequest(JSON.stringify(legacy)), options)
  assert.equal((await reply.json()).type, 5)

  const submit = await handleInteraction(makeRequest(JSON.stringify({
    ...command, type: 5, data: { custom_id: 'neon:status:submit-modal', components: [
      { type: 18, component: { type: 4, custom_id: 'confirmation', value: 'NEON' } },
    ] },
  })), options)
  assert.match((await submit.json()).data.content, /Prism ได้รับ Modal สำเร็จ/)
})

test('Wave 3 database commands are deferred privately, then the reply is edited in without pings', async () => {
  const { options, scheduled, edits } = context()
  const calls: string[] = []
  const community = {
    component: async () => 'unused',
    command: async (name: string) => { calls.push(name); return { content: 'You have **5 Shards**.', private: true } },
    deferred: ['shards'],
  }
  const shards = { ...command, data: { type: 1, name: 'shards', options: [{ type: 1, name: 'balance' }] } }
  const response = await handleInteraction(makeRequest(JSON.stringify(shards)), { ...options, community })
  assert.deepEqual(await response.json(), { type: 5, data: { flags: 64 } })
  assert.deepEqual(calls, [], 'no database work before the deferral')
  await scheduled[0]!()
  assert.deepEqual(calls, ['shards'])
  assert.deepEqual((edits[0] as [unknown, unknown])[1], { content: 'You have **5 Shards**.', allowed_mentions: { parse: [] } })
  // A failed command still answers.
  const failing = { ...community, command: async () => { throw new Error('db down') } }
  const again = await handleInteraction(makeRequest(JSON.stringify(shards)), { ...options, community: failing })
  assert.equal((await again.json()).type, 5)
  await scheduled[1]!()
  assert.match(((edits[1] as [unknown, { content: string }])[1]).content, /could not finish/)
})

test('music buttons are deferred privately, and the edit carries the queue buttons the reply returns', async () => {
  const { options, scheduled, edits } = context()
  const buttons = [{ type: 1 as const, components: [{ type: 2 as const, style: 2 as const, label: 'Skip', custom_id: 'prism:music:skip' }] }] as [{ type: 1; components: { type: 2; style: 2; label: string; custom_id: string }[] }]
  const community = {
    component: async (customId: string) => ({ content: `ran ${customId}`, components: buttons }),
    command: async () => null,
  }
  const press = { ...command, type: 3, data: { component_type: 2, custom_id: 'prism:music:skip' } }
  const response = await handleInteraction(makeRequest(JSON.stringify(press)), { ...options, community })
  assert.deepEqual(await response.json(), { type: 5, data: { flags: 64 } })
  await scheduled[0]!()
  assert.deepEqual((edits[0] as [unknown, unknown])[1], { content: 'ran prism:music:skip', allowed_mentions: { parse: [] }, components: buttons })
})

test('role menu choices are deferred privately and the reply mentions roles without pinging', async () => {
  const { options, scheduled, edits } = context()
  const calls: unknown[] = []
  const changeMenu = async (input: unknown) => { calls.push(input); return { added: ['111111111111111111'], removed: [], failed: 0 } }
  const pick = { ...command, type: 3, guild_id: '222222222222222222', locale: 'en-US',
    member: { roles: ['333333333333333333'], user: { id: '444444444444444444' } },
    message: { components: [] }, data: { component_type: 3, custom_id: 'prism:menu:222222222222222222:m:abcdefghijklmnopqrstuv', values: ['111111111111111111'] } }
  const response = await handleInteraction(makeRequest(JSON.stringify(pick)), { ...options, changeMenu })
  assert.deepEqual(await response.json(), { type: 5, data: { flags: 64 } })
  await scheduled[0]!()
  assert.deepEqual(calls[0], { customId: pick.data.custom_id, guildId: '222222222222222222', userId: '444444444444444444',
    message: { components: [] }, held: ['333333333333333333'], selected: ['111111111111111111'] })
  assert.deepEqual((edits[0] as [unknown, unknown])[1], { content: 'Added <@&111111111111111111>', allowed_mentions: { parse: [] } })

  const bot = { ...pick, member: { ...pick.member, user: { id: '444444444444444444', bot: true } } }
  const refused = await handleInteraction(makeRequest(JSON.stringify(bot)), { ...options, changeMenu })
  assert.equal((await refused.json()).type, 4, 'bots get a private refusal without any role change')
})

test('a form button answers with its modal in time, and the submit and review buttons are deferred privately', async () => {
  const { options, scheduled, edits } = context()
  const modal = { custom_id: 'prism:form:submit:staffapp', title: 'Apply', components: [] }
  const forms = { open: async () => modal, finish: async (customId: string) => `finished ${customId}` }
  const press = { ...command, type: 3, data: { component_type: 2, custom_id: 'prism:form:open:staffapp' } }
  assert.deepEqual(await (await handleInteraction(makeRequest(JSON.stringify(press)), { ...options, forms })).json(), { type: 9, data: modal })

  const closed = { open: async () => 'This form is closed.', finish: forms.finish }
  assert.deepEqual((await (await handleInteraction(makeRequest(JSON.stringify(press)), { ...options, forms: closed })).json()).data.content, 'This form is closed.')

  const submit = { ...command, type: 5, data: { custom_id: 'prism:form:submit:staffapp', components: [] } }
  assert.deepEqual(await (await handleInteraction(makeRequest(JSON.stringify(submit)), { ...options, forms })).json(), { type: 5, data: { flags: 64 } })
  await scheduled[0]!()
  assert.deepEqual((edits[0] as [unknown, unknown])[1], { content: 'finished prism:form:submit:staffapp', allowed_mentions: { parse: [] } })
})

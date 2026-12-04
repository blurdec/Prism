import assert from 'node:assert/strict'
import { generateKeyPairSync, sign } from 'node:crypto'
import test from 'node:test'
import { handleInteraction } from '../lib/discord/handler'
import { readSuggestionControl, signSuggestionControl, suggestionModal, suggestionPanelPayload } from '../lib/community/suggestion-signing'
import { parseSuggestionChange, parseSuggestionForm } from '../lib/community/suggestions'

const guild = '1400000000000000002'
const message = '1400000000000000004'
const secret = '4a'.repeat(32)
const form = (value: unknown) => ({ components: [{ type: 18, component: { type: 4, custom_id: 'suggestion', value } }] })

test('suggestion controls are bounded, guild-bound, and distinguish panel actions from a modal', () => {
  const view = signSuggestionControl(secret, 'view', guild)
  assert.deepEqual(readSuggestionControl(secret, view, guild), { action: 'view', messageId: undefined })
  assert.equal(readSuggestionControl(secret, view, message), null)
  assert.equal(readSuggestionControl(secret, view + 'x', guild), null)
  assert.equal(readSuggestionControl(secret, view.slice(0, -1) + '๐', guild), null)
  const modal = suggestionModal(secret, guild, message)
  assert.ok(modal.custom_id.length <= 100)
  assert.deepEqual(readSuggestionControl(secret, modal.custom_id, guild), { action: 'submitted', messageId: message })
  assert.deepEqual(suggestionPanelPayload(secret, guild).allowed_mentions, { parse: [] })
})

test('suggestion forms and staff decisions validate text and reject unrelated fields', () => {
  assert.equal(parseSuggestionForm(form(' Suggest a community meetup.  ')), 'Suggest a community meetup.')
  assert.equal(parseSuggestionForm(form('short')), null)
  assert.equal(parseSuggestionForm(form('🙂'.repeat(6))), null)
  assert.equal(parseSuggestionForm(form('x'.repeat(1001))), null)
  assert.deepEqual(parseSuggestionChange({ action: 'review', status: 'accepted', id: message, note: ' Thanks! ' }),
    { action: 'review', status: 'accepted', id: message, note: 'Thanks!' })
  assert.equal(parseSuggestionChange({ action: 'review', status: 'pending', id: message, note: '' }), null)
  assert.equal(parseSuggestionChange({ action: 'publish', channelId: message, guildId: guild }), null)
})

test('Discord dispatch opens the suggestion modal and defers submission privately', async () => {
  const { privateKey, publicKey } = generateKeyPairSync('ed25519')
  const app = '1400000000000000001'
  const now = Date.now()
  const timestamp = Math.floor(now / 1000).toString()
  const modal = suggestionModal(secret, guild, message)
  const jobs: (() => Promise<void>)[] = []
  let reply: unknown
  const options: Parameters<typeof handleInteraction>[1] = {
    applicationId: app,
    publicKeyHex: (publicKey.export({ format: 'der', type: 'spki' }) as Buffer).subarray(-32).toString('hex'),
    now: () => now,
    schedule: job => jobs.push(job),
    async edit(_target, content) { reply = content },
    suggestions: {
      open: () => modal,
      async finish(customId) { return customId === modal.custom_id ? 'Saved' : 'Unavailable' },
    },
  }
  function dispatch(type: number, data: unknown) {
    const body = JSON.stringify({ type, application_id: app, id: guild, token: 'fixture-token', data })
    const signature = sign(null, Buffer.from(timestamp + body), privateKey).toString('hex')
    return handleInteraction(new Request('https://example.com/api/discord/interactions', {
      method: 'POST', headers: { 'x-signature-ed25519': signature, 'x-signature-timestamp': timestamp }, body,
    }), options)
  }
  const opened = await dispatch(3, { component_type: 2, custom_id: signSuggestionControl(secret, 'open', guild) })
  assert.deepEqual(await opened.json(), { type: 9, data: modal })
  const submitted = await dispatch(5, { custom_id: modal.custom_id, ...form('Suggestion for the team') })
  assert.deepEqual(await submitted.json(), { type: 5, data: { flags: 64 } })
  assert.equal(jobs.length, 1)
  await jobs[0]?.()
  assert.deepEqual(reply, { content: 'Saved', allowed_mentions: { parse: [] } })
})

import assert from 'node:assert/strict'
import test from 'node:test'
import { parsePresetChange } from '../lib/embeds/presets'
import { readEmbedTemplate, storeEmbedTemplate } from '../lib/embeds/template'
import { appendTemplateVariable } from '../lib/message-variables'
import { embedTemplateValues, renderEmbedTemplate } from '../lib/embeds/variables'

test('insertion adds one whole token and respects the field budget', () => {
  assert.equal(appendTemplateVariable('', 'member', 8), '{member}')
  assert.equal(appendTemplateVariable('Hi', 'member', 11), 'Hi {member}')
  assert.equal(appendTemplateVariable('Hi\n', 'member', 11), 'Hi\n{member}')
  assert.equal(appendTemplateVariable('Hi', 'member', 10), null)
  assert.equal(appendTemplateVariable('Hi', 'bad}', 100), null)
})

test('manual embeds expand only their own tokens with supplied destination context', () => {
  const values = embedTemplateValues('Server {channel.link}', '1100000000000000001', '1100000000000000002')
  assert.deepEqual(renderEmbedTemplate({
    content: 'Visit {channel.link}', title: 'Welcome to {server.name}', description: 'Hello {member}', color: '#aabbcc',
  }, values), {
    content: 'Visit https://discord.com/channels/1100000000000000001/1100000000000000002',
    title: 'Welcome to Server {channel.link}', description: 'Hello {member}', color: '#aabbcc',
  })
})


test('existing presets stay literal and variable-enabled presets keep their setting', () => {
  const template = { content: '', title: '{server.name}', description: '', color: '#aabbcc' }
  const options = { action: 'save', name: 'Example', template } as const
  assert.deepEqual(parsePresetChange(options), options)
  assert.deepEqual(readEmbedTemplate(template), { template })
  const enabled = parsePresetChange({ ...options, variablesEnabled: true })
  assert.ok(enabled?.action === 'save')
  assert.deepEqual(readEmbedTemplate(storeEmbedTemplate(enabled)), { template, variablesEnabled: true })
})

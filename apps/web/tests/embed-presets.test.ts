import assert from 'node:assert/strict'
import test from 'node:test'
import { embedStarters, parsePresetChange } from '../lib/embeds/presets'

test('built-in presets are unique and use the same validator as saved templates', () => {
  assert.equal(new Set(embedStarters.map(preset => preset.id)).size, embedStarters.length)
  for (const preset of embedStarters) assert.ok(parsePresetChange({ action: 'save', ...preset }))
})

test('custom presets require a bounded name and actual message content', () => {
  const template = embedStarters[0]!.template
  assert.equal(parsePresetChange({ action: 'save', name: '  ', template }), null)
  assert.equal(parsePresetChange({ action: 'save', name: 'a\nname', template }), null)
  assert.equal(parsePresetChange({ action: 'save', name: 'Custom', template: { ...template, title: '', description: '' } }), null)
  assert.equal(parsePresetChange({ action: 'delete', id: 'event' }), null)
})

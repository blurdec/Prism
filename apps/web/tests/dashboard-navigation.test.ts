import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { dashboardFeatureGroups } from '../components/dashboard/feature-library-data'

test('Dashboard menu IDs and labels and Feature Library destinations are unique', () => {
  const source = readFileSync(new URL('../app/(server)/dashboard/[guildId]/page.tsx', import.meta.url), 'utf8')
  const menu = [...source.matchAll(/\{ id: '([^']+)', label: '([^']+)', icon: (\w+) \}/g)]
  assert.ok(menu.length >= 30)
  const ids = new Set(menu.map(match => match[1]))
  assert.equal(ids.size, menu.length)
  assert.equal(new Set(menu.map(match => match[2]?.toLowerCase())).size, menu.length)
  const cards = dashboardFeatureGroups.flatMap(group => group.features)
  const active = cards.filter(card => card.state !== 'planned')
  const destinations = active.map(card => card.view ?? card.href)
  assert.equal(new Set(destinations).size, destinations.length)
  assert.equal(new Set(cards.map(card => card.title.toLowerCase())).size, cards.length)
  assert.deepEqual(new Set(active.flatMap(card => card.view ? [card.view] : [])), ids)
  const sidebar = [...source.matchAll(/tabs: \[([^\]]+)\]/g)].flatMap(match =>
    [...match[1]!.matchAll(/'([a-z-]+)'/g)].map(view => view[1]!),
  )
  assert.equal(new Set(sidebar).size, sidebar.length)
  assert.deepEqual(new Set(sidebar), ids)
})

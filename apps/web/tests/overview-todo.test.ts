import assert from 'node:assert/strict'
import { test } from 'node:test'
import { readOverviewTodo, relativeTime, setupProgress } from '../lib/dashboard/overview-todo'
import type { ModuleReadiness } from '../lib/dashboard/readiness'
import type { SqlTag } from '../lib/dashboard/overview-insights'

const guild = '1100000000000000001'

test('Overview to-do reads waiting tickets and running giveaways for one server only', async () => {
  const seen: unknown[][] = []
  const sql = (async (strings: TemplateStringsArray, ...values: unknown[]) => {
    seen.push(values)
    const text = strings.join('?')
    if (text.includes('prism.tickets')) return [{ open: 3, waiting: 2, oldest: new Date('2026-12-18T10:00:00Z') }]
    if (text.includes('prism_community.giveaways')) return [{ id: '7', prize: 'Nitro', ends_at: '2026-12-18T15:00:00Z', entries: 42 }]
    return []
  }) as unknown as SqlTag
  assert.deepEqual(await readOverviewTodo(sql, guild), {
    openTickets: 3, waitingTickets: 2, oldestWaitingAt: '2026-12-18T10:00:00.000Z',
    giveaways: [{ id: '7', prize: 'Nitro', endsAt: '2026-12-18T15:00:00.000Z', entries: 42 }],
  })
  assert.deepEqual(seen, [[guild], [guild]])
})

test('Overview to-do is empty for a server with no tickets or giveaways', async () => {
  const sql = (async (strings: TemplateStringsArray) =>
    strings.join('?').includes('prism.tickets') ? [{ open: 0, waiting: 0, oldest: null }] : []) as unknown as SqlTag
  assert.deepEqual(await readOverviewTodo(sql, guild), { openTickets: 0, waitingTickets: 0, oldestWaitingAt: null, giveaways: [] })
})

test('setup progress counts only turned-on modules and lists unfinished ones first', () => {
  const mod = (id: string, status: ModuleReadiness['status'], enabled = true): ModuleReadiness => ({ id, name: id, view: id, enabled, status, checks: [] })
  const progress = setupProgress([mod('music', 'ready'), mod('tickets', 'needs-setup'), mod('levels', 'off', false), mod('logs', 'cant-check')])
  assert.equal(progress.ready, 1)
  assert.equal(progress.total, 3)
  assert.deepEqual(progress.steps.map(step => step.id), ['tickets', 'logs', 'music'])
})

test('relative times read naturally in Thai and English', () => {
  const now = Date.parse('2026-12-18T12:00:00Z')
  assert.equal(relativeTime('2026-12-18T15:00:00Z', now, 'th'), 'อีก 3 ชม.')
  assert.equal(relativeTime('2026-12-18T11:48:00Z', now, 'en'), '12 min ago')
  assert.equal(relativeTime('2026-12-21T12:00:00Z', now, 'en'), 'in 3 d')
})

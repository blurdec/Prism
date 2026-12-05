import assert from 'node:assert/strict'
import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { test } from 'node:test'
import { fileURLToPath } from 'node:url'

// The legacy neon.* views were dropped (migration 20261205000100); server code must read prism.* directly.
// Query the prism.* tables directly so writes (upserts) work and the code doesn't depend on those views.
test('server code queries prism.* tables, not the legacy neon.* views', () => {
  const root = fileURLToPath(new URL('..', import.meta.url))
  const offenders: string[] = []
  const walk = (dir: string) => {
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
      const path = join(dir, entry.name)
      if (entry.isDirectory()) walk(path)
      else if (/\.tsx?$/.test(entry.name) && /\bneon\.[a-z_]+/.test(readFileSync(path, 'utf8'))) offenders.push(path.slice(root.length))
    }
  }
  for (const dir of ['lib', 'app']) walk(join(root, dir))
  assert.deepEqual(offenders, [])
})

import assert from 'node:assert/strict'
import { readdir, readFile } from 'node:fs/promises'
import { join } from 'node:path'
import { test } from 'node:test'
import postgres from 'postgres'
import { baselineFile, migrate, type MigrationSql } from '../lib/database/migrate'

const testDatabase = process.env.PRISM_TEST_DATABASE_URL

const adapter = (sql: postgres.Sql): MigrationSql => ({
  begin: body => sql.begin(tx => body({ unsafe: query => tx.unsafe(query), query: (text, params) => tx.unsafe(text, params) as never })) as never,
})

test('every migration file is named, ordered and safe to run in a transaction', async () => {
  const directory = join(process.cwd(), '../../supabase/migrations')
  const names = (await readdir(directory)).filter(name => name.endsWith('.sql'))
  assert.ok(names.includes(baselineFile), 'the baseline file exists')
  for (const name of names) {
    assert.match(name, /^\d{14}_[a-z0-9_]+\.sql$/, name)
    assert.doesNotMatch(await readFile(join(directory, name), 'utf8'), /\bconcurrently\b/i, name)
  }
})

test('existing databases record old files as done, then apply only new files once', { skip: !testDatabase }, async () => {
  const sql = postgres(testDatabase!, { max: 1, onnotice: () => {} })
  try {
    await sql`drop table if exists prism.schema_files`
    await sql`drop table if exists prism.migrate_probe`
    const old = [{ name: '20261202000100_prism_twitch_notifications.sql', sql: 'select broken syntax here' }, { name: baselineFile, sql: 'select 1/0' }]
    assert.deepEqual(await migrate(adapter(sql), old), { state: 'up-to-date' }, 'files up to the baseline are not run again')
    const probe = { name: '20991231000100_prism_probe.sql', sql: 'create table prism.migrate_probe (id int); insert into prism.migrate_probe values (1);' }
    const lines: string[] = []
    assert.deepEqual(await migrate(adapter(sql), [...old, probe], line => lines.push(line)), { state: 'applied', files: [probe.name] })
    assert.deepEqual(lines, [`Applying ${probe.name}`])
    assert.deepEqual(await migrate(adapter(sql), [...old, probe]), { state: 'up-to-date' })
    assert.equal((await sql`select count(*)::int as n from prism.migrate_probe`)[0]?.n, 1, 'ran once')

    const wrapped = { name: '20991231000150_prism_wrapped.sql', sql: 'begin;\ninsert into prism.migrate_probe values (2);\ndo $$ begin perform 1; end $$;\ncommit;\n' }
    assert.deepEqual(await migrate(adapter(sql), [...old, probe, wrapped]), { state: 'applied', files: [wrapped.name] }, 'begin/commit inside a file are dropped')
    const broken = { name: '20991231000200_prism_broken.sql', sql: 'begin;\ncreate table prism.migrate_half (id int);\ncommit;\nselect 1/0;' }
    await assert.rejects(migrate(adapter(sql), [...old, probe, broken]), /division by zero/)
    assert.equal((await sql`select to_regclass('prism.migrate_half') as t`)[0]?.t, null, 'a failing file leaves nothing behind, even with its own commit')
    assert.equal((await sql`select count(*)::int as n from prism.schema_files where file = ${broken.name}`)[0]?.n, 0, 'and is not recorded')
    await assert.rejects(migrate(adapter(sql), [{ name: '20991231000300_prism_idx.sql', sql: 'create index concurrently x on prism.guilds (name)' }]), /CONCURRENTLY/)
  } finally {
    await sql`drop table if exists prism.migrate_probe`
    await sql`drop table if exists prism.schema_files`
    await sql.end()
  }
})

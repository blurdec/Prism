// Applies the SQL files in supabase/migrations that this database has not run yet, each in its own
// transaction, recorded in prism.schema_files. Runs before every production build, so a push that needs
// a new table works as soon as it is deployed; a failing file stops the build and the old deployment stays live.

export type MigrationFile = { name: string; sql: string }
export type MigrationSql = {
  /** Runs `body` in one transaction. */
  begin<T>(body: (tx: MigrationTx) => Promise<T>): Promise<T>
}
export type MigrationTx = { unsafe(query: string): Promise<unknown[]>; query(text: string, params: string[]): Promise<{ file?: string; ok?: boolean }[]> }

/**
 * Files up to this one were applied by hand before automatic migrations existed. A database that already
 * has Prism's tables but no prism.schema_files records them as done instead of running them again.
 */
export const baselineFile = '20261210000200_prism_boost_voice_panel.sql'

export const migrationName = /^\d{14}_[a-z0-9_]+\.sql$/

/** Files may wrap themselves in begin; … commit; — the runner already gives each file its own transaction. */
export function withoutTransaction(sql: string) {
  return sql.replace(/^[ \t]*(begin|commit)[ \t]*;[ \t]*$/gim, '')
}

export type MigrationResult = { state: 'applied'; files: string[] } | { state: 'up-to-date' } | { state: 'no-prism-schema' }

export async function migrate(sql: MigrationSql, files: MigrationFile[], log: (line: string) => void = () => {}): Promise<MigrationResult> {
  const ordered = files.filter(file => migrationName.test(file.name)).sort((a, b) => a.name.localeCompare(b.name))
  for (const file of ordered) {
    if (/\bconcurrently\b/i.test(file.sql)) throw new Error(`${file.name} uses CONCURRENTLY, which cannot run inside a transaction.`)
  }
  const pending = await sql.begin(async tx => {
    // One deploy at a time; the lock ends with the transaction.
    await tx.unsafe("select pg_advisory_xact_lock(hashtext('prism.schema_files'))")
    const [prism] = await tx.query("select to_regclass('prism.guilds') is not null as ok", [])
    if (!prism?.ok) return null
    await tx.unsafe('create table if not exists prism.schema_files (file text primary key, applied_at timestamptz not null default now())')
    await tx.unsafe('revoke all on prism.schema_files from public')
    const [count] = await tx.query('select count(*)::int::text as file from prism.schema_files', [])
    if (count?.file === '0') {
      for (const file of ordered.filter(item => item.name <= baselineFile)) await tx.query('insert into prism.schema_files (file) values ($1) on conflict do nothing', [file.name])
    }
    const done = new Set((await tx.query('select file from prism.schema_files', [])).map(row => row.file))
    return ordered.filter(file => !done.has(file.name))
  })
  if (pending === null) return { state: 'no-prism-schema' }
  if (pending.length === 0) return { state: 'up-to-date' }
  const applied: string[] = []
  for (const file of pending) {
    await sql.begin(async tx => {
      await tx.unsafe("select pg_advisory_xact_lock(hashtext('prism.schema_files'))")
      const [already] = await tx.query('select true as ok from prism.schema_files where file = $1', [file.name])
      if (already?.ok) return
      log(`Applying ${file.name}`)
      await tx.unsafe(withoutTransaction(file.sql))
      await tx.query('insert into prism.schema_files (file) values ($1)', [file.name])
      applied.push(file.name)
    })
  }
  return applied.length ? { state: 'applied', files: applied } : { state: 'up-to-date' }
}

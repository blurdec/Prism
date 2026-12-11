// Before `next build`: applies new supabase/migrations files to the production database.
// Runs only on Vercel production builds (or with PRISM_MIGRATE=1); every other build skips it. When it runs, anything
// that would leave the schema behind the code (no database URL, no migrations folder, no Prism tables) stops the build.
import { readdir, readFile } from 'node:fs/promises'
import { join } from 'node:path'
import postgres from 'postgres'
import { migrate, migrationName } from '../lib/database/migrate'
import { databaseTls, runtimeDatabaseUrl } from '../lib/supabase/database-tls'

async function main() {
  if (process.env.VERCEL_ENV !== 'production' && process.env.PRISM_MIGRATE !== '1') return console.log('Database migrations: skipped (not a production build).')
  const url = process.env.SUPABASE_DATABASE_URL?.trim()
  if (!url) throw new Error('SUPABASE_DATABASE_URL is not set for this production build. Add it in Vercel → Settings → Environment Variables (Production).')
  const directory = join(process.cwd(), '../../supabase/migrations')
  const names = await readdir(directory).catch(() => null)
  if (!names) throw new Error('supabase/migrations is not in the build. Turn on "Include files outside the root directory" in Vercel → Settings → Build and Deployment.')
  const files = await Promise.all(names.filter(name => migrationName.test(name)).map(async name => ({ name, sql: await readFile(join(directory, name), 'utf8') })))
  const sql = postgres(runtimeDatabaseUrl(url), { prepare: false, fetch_types: false, max: 1, connect_timeout: 10, onnotice: () => {}, ssl: databaseTls(new URL(url).hostname) })
  try {
    const result = await migrate({
      begin: body => sql.begin(tx => body({ unsafe: query => tx.unsafe(query), query: (text, params) => tx.unsafe(text, params) as never })) as never,
    }, files, line => console.log(`Database migrations: ${line}`))
    if (result.state === 'no-prism-schema') throw new Error('This database has no Prism tables (prism.guilds). Check that SUPABASE_DATABASE_URL points at the Prism project.')
    else if (result.state === 'up-to-date') console.log('Database migrations: up to date.')
    else console.log(`Database migrations: applied ${result.files.length} file(s).`)
  } finally {
    await sql.end({ timeout: 5 })
  }
}

main().catch(error => {
  // The message names the failing file and Postgres's reason; it never includes the connection string.
  console.error('Database migrations failed; the deployment stops so the current version stays live.')
  console.error(error instanceof Error ? error.message : error)
  process.exit(1)
})

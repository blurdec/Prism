# Run the dashboard locally, signed in, without Discord

For development and checks only. Nothing here talks to the real Discord or to Production.

1. Postgres 16 with the schema: create a database, then apply `tests/fixtures/prism-core.sql` and every file in
   `supabase/migrations` in order. The fixture rebuilds the core `prism.*` tables, which were created on Production
   outside this repo.
2. Fake Discord: `node scripts/local/fake-discord.mjs` (port 5999). One test server, `1500000000000000001`, with
   roles, channels, members, commands, messages, AutoMod rules and events kept in memory. Set `FAKE_DISCORD_LOG`
   to a file to log every call.
3. App: `npm run build`, then start it with the Discord calls sent to the fake:

   ```sh
   NODE_OPTIONS="--import $PWD/scripts/local/redirect-discord.mjs" npx next start -p 3000
   ```

   Environment: `DISCORD_APPLICATION_ID=1500000000000000003`, `DISCORD_CLIENT_SECRET` (any),
   `DISCORD_REDIRECT_URI=http://localhost:3000/api/auth/callback`, `DISCORD_BOT_TOKEN` (any),
   `DASHBOARD_SESSION_SECRET` (64 hex characters), `SUPABASE_DATABASE_URL` (must include a password).
4. Sign in: `node --conditions=react-server --import tsx scripts/local/session-cookie.ts > cookie.txt` prints a
   session cookie for the fake owner account.
5. Checks:
   - `node scripts/local/walk-dashboard.mjs cookie.txt out/` opens every view at 1440px and 390px and reports
     errors, failed API calls and horizontal overflow.
   - `node scripts/local/exercise-dashboard.mjs cookie.txt out/ [view …]` fills and submits the forms on each view
     and lists every API answer and message. It refuses any address other than localhost.

Integration tests use the same database setup: `PRISM_TEST_DATABASE_URL=… npm run test:integration`.

Every slash command at once: `node --conditions=react-server --import tsx scripts/local/sweep-commands.ts key.pem discord.log` turns every module on for the fake server, sends each command and subcommand signed like Discord (set `DISCORD_PUBLIC_KEY` to the matching public key) and prints each answer.

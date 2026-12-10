# Working on Prism

Before changing files, read the [README work log](README.md#สถานะงานและงานค้าง) and the [project handoff](docs/HANDOFF.md). Check the current branch and the live environment before relying on a previous deployment status.

## Working branch

Develop and commit Prism changes directly on `main`. Before editing, fast-forward local `main` from `origin/main` while preserving any unrelated work.

## Every feature connects bot and dashboard

- A new bot feature ships with its dashboard page (settings, preview where it helps, and Thai text) in the same change. No bot-only or dashboard-only features.
- Add the feature to the go-live readiness report (`lib/dashboard/readiness.ts`) so the dashboard shows what is missing (permissions, channels, worker, keys) and how to fix it.
- It must work after deploy without manual steps beyond the documented one-time setup. Settings saved before the change keep loading (backward-compatible parsers).
- Cover the bot path and the dashboard API with tests.
- Database changes go in a new `supabase/migrations/<14-digit timestamp>_<name>.sql` file. Production builds apply it automatically (`apps/web/scripts/migrate.ts`), each file in one transaction: never edit an applied file, and don't use `CONCURRENTLY`.

## Required handoff for every agent

These rules apply to every bot, AI agent, and automated contributor working in this repository. Human contributors should use the same log.

- Update the README work log before each pause or handoff, including investigations, partial work, and blockers. Keep an entry for what changed, what is pending, and the exact next action or dependency.
- Record which checks ran and their results. Distinguish local changes, changes pushed to GitHub, preview builds, production deployments, and live verification.
- Keep the feature table and dated notes in [docs/HANDOFF.md](docs/HANDOFF.md) aligned with the README when there are additional implementation details.
- Commit and push the README update with related changes when authorized. If pushing is blocked, leave the update in the working branch and report the blocker.
- Keep credentials, signed URLs, private Discord data, and customer content out of the README, handoff, commits, and issues.

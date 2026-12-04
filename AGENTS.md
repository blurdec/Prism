# Working on Prism

Before changing files, read the [README work log](README.md#สถานะงานและงานค้าง) and the [project handoff](docs/HANDOFF.md). Check the current branch and the live environment before relying on a previous deployment status.

## Working branch

Develop and commit Prism changes directly on `main`. Before editing, fast-forward local `main` from `origin/main` while preserving any unrelated work.

## Skills for Prism

Use the available skills that apply to the work in this turn. Read their instructions before the relevant work and tell the user when applying a skill for the first time. Keep these choices compatible with the main-only workflow above.

| Work | Skill guidance |
| --- | --- |
| Feature implementation | Use `planning-and-task-breakdown` for multi-step work and `incremental-implementation` for the changes. Check existing modules and navigation before adding an entry point. |
| Web and dashboard | Use `frontend-ui-engineering` for accessible responsive controls and `lucide-simple-icons` for interface icons. Use `browser-testing-with-devtools` or the available browser tools to verify desktop and mobile flows. |
| Discord and authentication | Use `source-driven-development` to check Discord's current documentation. Use `api-and-interface-design` for new contracts and `security-and-hardening` for OAuth, sessions, permissions, webhooks, and external input. |
| Database | Use `supabase:supabase` and `supabase:supabase-postgres-best-practices` for Supabase or PostgreSQL work. Verify migrations, access controls, and concurrency where applicable. |
| Bugs and verification | Use `systematic-debugging` to trace failures and `verification-before-completion` before reporting success. Record which checks passed, failed, or were skipped. |
| GitHub and deployment | Use `git-workflow-and-versioning` with the `main` workflow above. Use `vercel:deployments-cicd` for releases and confirm the deployed revision and the affected production routes. Use `vercel:env-vars` when handling Vercel configuration. |

## Required handoff for every agent

These rules apply to every bot, AI agent, and automated contributor working in this repository. Human contributors should use the same log.

- Update the README work log before each pause or handoff, including investigations, partial work, and blockers. Keep an entry for what changed, what is pending, and the exact next action or dependency.
- Record which checks ran and their results. Distinguish local changes, changes pushed to GitHub, preview builds, production deployments, and live verification.
- Keep the feature table and dated notes in [docs/HANDOFF.md](docs/HANDOFF.md) aligned with the README when there are additional implementation details.
- Commit and push the README update with related changes when authorized. If pushing is blocked, leave the update in the working branch and report the blocker.
- Keep credentials, signed URLs, private Discord data, and customer content out of the README, handoff, commits, and issues.

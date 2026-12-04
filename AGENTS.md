# Working on Prism

Before changing files, read the [README work log](README.md#สถานะงานและงานค้าง) and the [project handoff](docs/HANDOFF.md). Check the current branch and the live environment before relying on a previous deployment status.

## Working branch

Develop and commit Prism changes directly on `main`. Before editing, fast-forward local `main` from `origin/main` while preserving any unrelated work.

## Required handoff for every agent

These rules apply to every bot, AI agent, and automated contributor working in this repository. Human contributors should use the same log.

- Update the README work log before each pause or handoff, including investigations, partial work, and blockers. Keep an entry for what changed, what is pending, and the exact next action or dependency.
- Record which checks ran and their results. Distinguish local changes, changes pushed to GitHub, preview builds, production deployments, and live verification.
- Keep the feature table and dated notes in [docs/HANDOFF.md](docs/HANDOFF.md) aligned with the README when there are additional implementation details.
- Commit and push the README update with related changes when authorized. If pushing is blocked, leave the update in the working branch and report the blocker.
- Keep credentials, signed URLs, private Discord data, and customer content out of the README, handoff, commits, and issues.

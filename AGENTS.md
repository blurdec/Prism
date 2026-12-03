# Working on Prism

Read [the project handoff](docs/HANDOFF.md) before starting work. Check the current branch, GitHub, and the live environment when a recorded status matters to your task. The handoff records what was observed and when.

## Record every work session

- When starting or changing work, find or add its row in the handoff. Update it before each handoff or pause, including when a task is blocked, unfinished, or involved investigation only.
- Record what changed or was investigated, the current state, the exact next action, and any dependency or access needed. Include the relevant file paths, GitHub issue, PR, branch, commit, or deployment link as available.
- List the verification actually performed and the result. Record separately whether code was pushed, deployed, and verified on the live service. Note anything you could not test.
- Update the feature row and add a short dated note under Recent work. Keep open work easy to find and keep links to completed work for context.
- Commit and push the update with the code when possible. If implementation is unfinished or on a feature branch, push the handoff to the appropriate GitHub branch and link it from the PR or relevant issue if one exists. If a push is blocked, keep the handoff in the workspace and report the branch and exact blocker.
- Keep documentation on GitHub safe to publish. Record configuration variable names and required roles only. Keep credentials, signed URLs, private Discord data, and customer content out of commits, PRs, and issues.

Use [README.md](README.md) for setup and service configuration. Product and deployment decisions are recorded in the handoff as they are made.

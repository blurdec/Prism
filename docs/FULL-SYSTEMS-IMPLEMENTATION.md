# Prism Full Systems Implementation Plan

This branch is the integration-ready implementation track. It must not require Discord bot credentials to build, run, or test the web UI and domain logic. External credentials are added later by the owner through private environment settings; never commit tokens or secrets.

## Delivery rules

- Keep the current production branch unchanged until a feature is implemented, tested, reviewed, and approved.
- No paid services, paid APIs, paid hosting, or plans that create usage charges. Prefer existing Vercel, GitHub, and the current Supabase project.
- Use mock adapters and deterministic fixtures for local tests. A mock must be visibly labelled as demo and must never report a real message, live event, or moderation action as completed.
- Every real Discord action must be authorized server-side, checked against guild/channel/role permissions, and logged. Do not rely on client-side permission checks.
- Do not scrape TikTok or bypass platform controls. Only implement supported, permitted data sources. If TikTok does not expose a reliable free public LIVE event interface, show the integration as awaiting approved credentials/access rather than claiming it works.
- All integrations must be idempotent, rate-limited, retry-safe, and observable. Keep secrets server-side only.

## Existing repository facts

- The website already has Discord OAuth/session handling, an interaction endpoint, dashboard settings API, activity dashboard, feature demos, command catalog, card catalog, leaderboard, status page, and a Twitch EventSub notification pipeline.
- The command catalog currently marks only `/prism-status` as `handled`; the other listed commands are specifications/proposals, not working handlers.
- Music worker is a separate persistent Node service. It currently supports a local Ogg/Opus catalog and prefix commands `!prism list/play/queue/skip/stop`. It is not a full slash-command music system and needs a persistent host plus bot token to run.
- Dashboard feature controls and demos exist, but several controls are preview-only or have incomplete persistence/Discord execution.
- Twitch notification backend and migration exist. YouTube and TikTok live notification providers are not present in the repository at this point.
- The current notification schema only stores one Twitch rule per guild. A multi-platform model is needed.

## Feature completion matrix

Status meanings: Existing = code exists; Preview = browser-only or simulated; Spec = catalog/UI describes it but handler/domain logic is not implemented; Pending credentials = can be implemented/tested with mocks now but cannot be connected to a real provider until credentials/permissions are supplied.

| System | Target functionality | Current status | Required work before credentials |
|---|---|---|---|
| Discord foundation | Slash commands, buttons, modals, permission checks, interaction routing, audit log | Partial | Command router, command registration manifest, shared response helpers, tests |
| Server dashboard | Guild selection, settings, channel/role configuration, feature toggles | Partial | Persist all settings, server-side validation, per-feature settings sections |
| Music | Queue, play/pause/resume/skip/stop, volume, DJ role, source/catalog, now playing | Preview/partial worker | Domain queue tests, worker control API, adapter interface, permission checks, no copyrighted/unauthorized media sourcing |
| Moderation | warn, warnings, timeout, kick, ban, purge, case history, mod-log channel | Spec | Safe action service, hierarchy/permission enforcement, confirmation flows, audit records |
| Welcome & roles | Welcome messages, leave messages, auto-role, reaction/button roles | Not complete | Configuration model, event handlers, role hierarchy validation, anti-abuse tests |
| Levels & XP | Message XP, cooldown, anti-spam, levels, rank card/data, rewards and role rewards | Partial settings/spec | XP service, persistence, abuse prevention, leaderboard queries, tests |
| Economy | Wallet, daily, work, pay, transaction history, cooldowns, anti-exploit safeguards | Existing database reads/demo/spec | Transactional service, idempotency, atomic balance changes, limits and audit log |
| Mini-games | Slots, coin flip, blackjack | Demo/spec | Server-side game state, fair randomness, atomic settlement, abuse/cooldown tests |
| Cards | Gacha, rarity rates, inventory, duplicates, collection/codex | Catalog/demo/spec | Drop-rate configuration, auditable random draws, inventory persistence, transaction safety |
| Server decorator | Templates, preview, apply, resume, rename queue | Browser preview/spec | Discord channel/category adapter, dry-run, permissions, idempotent jobs, rollback/reporting |
| Tickets | Panel, open, claim, assign, close, transcript, staff access | Preview/spec | Ticket lifecycle service, private-channel permission overwrites, transcript storage/access controls, audit trail |
| Live alerts | Twitch, YouTube Live, TikTok LIVE, multi-channel rules, templates, retries, dedupe | Twitch partial; others absent | Provider interface, unified schema, per-platform rule editor, event dedupe/outbox, test fixtures |
| Leaderboard | XP, credits, cards and configurable public/private guild boards | Partial | Real ranking queries, privacy controls, pagination/cache |
| Status | Service health, history, incidents | Partial | Real probes and truthful service states; never expose secrets |
| Privacy/security | RLS, authorization, input validation, rate limits, audit, retention, export/delete | Partial | Security review of every table/API, migration tests, secret hygiene, retention policy |

## Integration boundaries

### Discord
Build all command definitions, domain services, tests, and dashboard forms without a bot token. Real command registration, Gateway events, channel/role lookups, message sends, and moderation actions remain disabled until the owner supplies the Discord application/bot configuration and installs the bot with minimum permissions.

### Twitch
The existing EventSub pipeline can be extended and tested with signed fixture events. Real delivery needs the Twitch app credentials, EventSub secret, Discord bot token, public callback URL, database migration, and a scheduler/cron secret.

### YouTube
Build a provider adapter and notification rule model now. Live detection must use an official supported source and documented quota. Do not promise real-time alerts until API access and quota are configured. A public channel feed alone must not be treated as guaranteed LIVE-state detection.

### TikTok
Build the provider boundary and UI now. Real LIVE detection requires a supported, permitted access method for the target account/creator. Do not scrape, bypass login, or use unofficial services that could violate platform rules or incur charges. If no eligible free method exists, keep it visibly marked as not connected.

## Suggested implementation order

1. Inventory schemas and security boundaries; write tests around current behaviour.
2. Build shared Discord interaction/command router and registration manifest.
3. Build database-backed settings and audit infrastructure with additive migrations.
4. Implement moderation and welcome/auto-role.
5. Implement levels/XP and leaderboard.
6. Implement economy and mini-games with atomic transactions.
7. Implement cards and inventory.
8. Implement ticket lifecycle and transcript access.
9. Implement server decorator apply/resume with dry-run and idempotency.
10. Complete music controls and worker communication.
11. Generalize live alerts to multiple providers; retain Twitch, add YouTube adapter, and TikTok adapter only where permitted access exists.
12. Finish privacy/security review, tests, preview QA, and staged deployment.

## Acceptance criteria

A feature is complete only when:
- It has real server-side domain logic and persistence where required, not only a UI or demo.
- It has permission and ownership checks at the server boundary.
- It has unit/integration tests for success, denial, invalid input, retries, and duplicate events.
- The dashboard shows truthful states: Demo, Not connected, Connected, Error, or Disabled.
- It can be configured before credentials are supplied and activated later without rewriting the feature.
- It does not add paid dependencies or external services.

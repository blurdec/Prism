# Prism website production audit

This audit covers the Next.js website in `apps/web`. The Discord Gateway worker, live voice configuration, and Supabase migrations were outside the repository snapshot. The initial production release was compared with GitHub commit `2c139ee`.

## Findings and changes

| Priority | Area and files | Finding and change |
| --- | --- | --- |
| P1 | `app/[locale]`, `components/i18n`, `lib/i18n.ts`, `components/shell` | Production served Thai only. Thai keeps existing URLs. English uses `/en`. The language picker preserves queries and fragments when switching on the current page. The requested locale controls the document language, page text, form feedback, navigation, and metadata. |
| P1 | `lib/discord/vote-config.ts`, `components/shell/vote-link.tsx`, `components/home/pricing.tsx` | Voting links opened the Top.gg directory. Links render only when `PRISM_TOP_GG_URL` names a Top.gg bot listing whose ID matches `DISCORD_APPLICATION_ID`. No verified listing was available during the audit. |
| P1 | `lib/discord/support-invite.ts`, `app/[locale]/faq`, `app/[locale]/privacy` | Privacy and shared navigation applied different support-invite validation. They now use the shared validator. Pages provide available help paths when no invitation is configured. |
| P1 | `app/api/auth`, `app/invite/route.ts`, `lib/dashboard/session.ts`, `lib/discord/invite.ts` | OAuth previously dropped the selected language. An install without an exchangeable code could also carry a success-shaped redirect. The requested language now travels with the OAuth attempt, and unverified installs show their own state. The timeout and cookie cleanup apply to callbacks. |
| P1 | `app/api/dashboard/settings/route.ts`, `lib/dashboard/settings-request.ts` | Settings accepted extra envelope keys and had no per-session request budget. The API checks an exact envelope with a 2 KiB body limit, retains origin and guild authorization, and returns localized errors with explicit codes. The bounded in-memory budget is scoped to a Vercel instance. |
| P1 | `app/robots.ts`, `app/sitemap.ts`, `lib/site-metadata.ts`, `next.config.ts` | Production returned 404 for the sitemap and robots file. The sitemap now lists 26 public locale variants. SEO metadata includes canonical URLs, language alternates, localized social metadata, and an existing 1200 × 630 PNG share card. Dashboard and invite setup metadata opt out of indexing. |
| P2 | `components/{cards,commands,dashboard,demo,features,home}`, `app/[locale]/status`, `app/{globals,landing}.css` | Refined mobile controls and keyboard states, exposed dashboard loading and feedback, preserved status on refresh failure, and stopped demo audio when leaving its panel. The landing hero renders without an entrance animation. |
| P2 | `next.config.ts`, `eslint.config.mjs`, `package.json`, `tests` | Added frame, content type, referrer and permissions headers plus repeatable ESLint, TypeScript and route integration checks. Existing signed Discord interactions, safe mentions, minimum install permissions, PKCE, AES-GCM and parameterized SQL remain in use. |

## Route inventory

| Group | Routes |
| --- | --- |
| Public, indexed | `/`, `/cards`, `/commands`, `/demo`, `/faq`, `/features/music`, `/features/rooms`, `/features/tickets`, `/leaderboard`, `/premium`, `/privacy`, `/status`, `/terms`, and their `/en` equivalents |
| Public entry points, excluded from sitemap | `/dashboard`, `/dashboard/[guildId]`, `/invite/setup`, and their `/en` equivalents |
| Redirect and transport | `/invite`, `/api/auth/discord`, `/api/auth/callback`, `/api/auth/callback/discord`, `/api/auth/logout`, `/api/dashboard/settings`, `/api/discord/interactions`, `/api/status` |
| Crawl and visual assets | `/robots.txt`, `/sitemap.xml`, `/social-card`, `/icon.svg` |

Thai URLs are canonical without a prefix. Requests to `/th` permanently redirect to the corresponding canonical URL. OAuth endpoints stay on their registered paths. English invite and login links carry the language into the OAuth attempt.

## Release checks

Run from `apps/web` with Node.js 24.

```sh
npm ci
npm run lint
npm test
npm run test:integration
npm run build
npm run typecheck
```

The integration tests exercise actual Next.js handlers with synthetic credentials and controlled Discord responses. Production verification of a successful install, a logged-in guild administrator, and a database write requires configured Discord and Supabase services.

## Activation still needed

- Set the Discord application ID, Ed25519 public key, client secret, allowed OAuth callback URLs, and an independent session key. Replacing the session key requires users to sign in again.
- Configure Supabase and the voice worker before enabling live dashboard data or advertising live audio. The repo does not include the production database migrations.
- Publish the verified Prism listing and community invite. Set `PRISM_TOP_GG_URL` and `PRISM_SUPPORT_DISCORD_URL`, then redeploy. Set a working `PRISM_PRIVACY_CONTACT_EMAIL` (the old `NEON_` names are still read) or a maintained support invite for privacy requests.
- Configure the status history provider to display measured 30-day history. Treat browser performance samples as lab observations until production field data is available.

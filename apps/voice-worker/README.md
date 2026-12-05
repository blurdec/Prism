# Prism Music Worker

The worker keeps a Discord Gateway connection on a persistent host and hands voice playback to **Lavalink 4.2.2**. Lavalink negotiates Discord voice encryption with DAVE. The worker relays the Discord voice session ID, endpoint, token, and channel ID through the [Moodenglink](https://github.com/Moodeng-LAB/moodenglink) Lavalink client (pinned to 1.11.1). Prism keeps its own queue; the client's queue, autoplay and voice retries are off. Vercel continues to own slash interactions. This service uses prefix commands to avoid acknowledging the same command twice.

## Start with Docker Compose

1. Enable **Message Content Intent** in Discord Developer Portal → Bot. Add Prism to the servers you want to use, with **View Channel**, **Send Messages**, **Read Message History**, **Connect**, and **Speak** in the relevant channels.
2. In `apps/voice-worker`, copy `.env.example` to `.env`. Set the worker's `DISCORD_BOT_TOKEN`, the permitted guild IDs in `PRISM_MUSIC_GUILD_IDS`, and one strong `LAVALINK_PASSWORD` shared by both containers. You can generate a URL-safe password with `openssl rand -hex 24`. For Compose, keep `LAVALINK_URL=http://lavalink:2333`.
3. Run `docker compose up -d --build`. Run one music worker for this bot token on a host with outbound HTTPS, WebSocket, and voice UDP access. The worker checks the Lavalink version before starting and allows stable v4 releases from 4.2.2 onward.
4. Join a Discord voice channel and type `!prism play <song title>` to search and play a SoundCloud match. Use `docker compose logs worker lavalink` to check startup failures.

The Compose service keeps Lavalink on the project network and publishes no host port. Keep port 2333 private. For a separately hosted node, set `LAVALINK_URL` to its HTTP(S) origin and use TLS for access outside a trusted network. The supplied Lavalink configuration enables SoundCloud search and local files. Arbitrary HTTP media and user-supplied URLs are excluded by the configuration and command parser.

## Optional audio catalog

Mount only audio that the server has permission to stream. Place your catalog under `apps/voice-worker/media` and set `PRISM_MUSIC_CATALOG=/media/catalog.json` to enable it.

```json
[
  { "id": "community-intro", "title": "Community Intro", "file": "community-intro.ogg" }
]
```

Files must be stereo Ogg Opus at 48 kHz. Convert audio you have approval to stream with `ffmpeg -i input.wav -vn -c:a libopus -ar 48000 -ac 2 community-intro.ogg`. The worker and Lavalink mounts are read-only. Ensure the worker (UID 1000) and Lavalink (UID 322) can read the files. Catalog changes take effect after restarting the worker.

## Commands

| Command | Action |
| `!prism help` | Show Prism bot and music commands |
| `!prism ping` | Check whether Prism is online and responding |
| --- | --- |
| `!prism list` | List catalog IDs or show search help |
| `!prism play <title or catalog-id>` | Start or queue a track |
| `!prism queue` | Show the current track and the next tracks |
| `!prism pause` / `!prism resume` | Pause or resume the current track |
| `!prism skip` | Advance to the next track |
| `!prism stop` | Clear the queue and disconnect |

Playback controls apply in the bot's voice channel. The track requester or a member with **Manage Server** can pause, resume, skip, or stop. A requester can remove their own queued tracks; a member with **Manage Server** can remove any queued track, shuffle the waiting queue, or clear it. Clearing the queue does not interrupt the track that is currently playing. Prism leaves after 30 seconds of inactivity. Queues live in process memory. A brief WebSocket interruption can resume the same Lavalink session. A node restart loses active queues, and users can start a new playback session once Lavalink reconnects.

For development with Node.js 24.17 or newer, run `npm ci && npm test`, then `node --env-file=.env dist/src/index.js` against a configured node. Use the same absolute catalog path in the worker and Lavalink when running separately. See the [Lavalink 4.2.2 release](https://github.com/lavalink-devs/Lavalink/releases/tag/4.2.2) and [Discord privileged intent documentation](https://docs.discord.com/developers/events/gateway#privileged-intents).

## /music slash command

Discord sends slash commands and button presses to the website, not to this worker. To use `/music` (play, queue, skip, pause, resume, stop, shuffle, clear, remove) and the queue buttons:

1. Apply `supabase/migrations/20261205000300_prism_music_commands.sql` to the website's database.
2. Set `PRISM_MUSIC_DATABASE_URL` on the worker to the same Postgres connection string the website uses (`DATABASE_URL`). Keep it in `.env` only.
3. Turn on **Dashboard → Music** for the server. Saving adds `/music` to that server; turning it off removes it.

The website stores each request in `prism.music_commands` (the interaction ID, server, member, command and search text; no interaction token). The worker checks for new requests every 1.5 seconds, only for servers in `PRISM_MUSIC_GUILD_IDS`, runs them with the same rules as `!prism`, and writes the reply back; the website then edits the member's private reply. Replies follow the member's Discord language (Thai by default, English for `en`). If no worker takes a request within 15 seconds, the member is told the Music Worker is offline or not set up for the server. Rows are deleted after one day.

## Discord music panel controls

Use the existing `/music` database setup above and apply `20261205000400_prism_music_panel_controls.sql` before operating the panel. Enable Music in Dashboard and keep `PRISM_MUSIC_GUILD_IDS` and any custom `PRISM_MUSIC_PREFIX` consistent on the web app and Worker. From `apps/web`, run `node scripts/register-music-setup.mjs` with the bot credentials for the selected guilds, then use `/setup` in Discord.

For the five-icon transport row, run `node scripts/register-music-icons.mjs` from `apps/web` with `DISCORD_APPLICATION_ID` and `DISCORD_BOT_TOKEN`. It reuses existing Prism icons and prints the `PRISM_MUSIC_ICON_IDS` value to set on the Voice Worker. Missing icons use text labels.

Start audio in a test voice channel. Check the main row for Stop, Previous, Pause/Resume, Next and Shuffle, then use the separate volume row. Playback uses the existing requester or Manage Server check in Prism’s voice channel. Shuffle requires Manage Server. Previous is available after at least one track and when the queue has room to hold the interrupted track.

## Gateway shard status

Apply `supabase/migrations/20261202000300_prism_gateway_status.sql` to the same database used by the website. Set `PRISM_SHARD_STATUS_TOKEN` to the same random 64-character hexadecimal value on the worker and website. The Music Worker also reports whether its Lavalink node is connected and verified; the dashboard's go-live check (Setup & permissions) shows **Music** as ready only when that report is fresh, Music is turned on in Settings, and Prism has Connect and Speak. Set `PRISM_SHARD_STATUS_ORIGIN` on the worker to the website’s HTTPS origin.

The single Gateway worker reports its shard IDs, connection state, heartbeat latency, and available server counts every 30 seconds. The status page marks a snapshot stale after 90 seconds. Server ID lookup runs in the browser. No guild IDs, names or member records are published.

## Welcome, goodbye and welcome DMs

The member worker is a separate process and can run without Lavalink. Run one member worker for the Prism bot.

1. Enable **Server Members Intent** in Discord Developer Portal → Bot. Ensure Prism can view and send in the chosen channels. Grant Embed Links for embed messages.
2. Set a shared random relay secret of at least 32 characters as `PRISM_MEMBER_EVENTS_TOKEN` on the web deployment and the member worker. Set `PRISM_MEMBER_EVENTS_ORIGIN` on the worker to the HTTPS Prism web origin and set `DISCORD_BOT_TOKEN` to Prism's token.
3. On Node.js 24 run `npm ci && npm run build` from this directory, then launch `npm run start:members` under your host's process manager. With the included Dockerfile, use `node dist/src/member-events.js` as the container command.
4. Save a rule in **Dashboard → Welcome & Goodbye**. Verify join and leave delivery with a test member and verify welcome DM separately with DMs enabled for the test account.

### Owner setup checklist

Production status on 3 December 2026: the Vercel project `prism-bot` has `DISCORD_BOT_TOKEN`, `DISCORD_APPLICATION_ID`, `DISCORD_CLIENT_SECRET`, `DASHBOARD_SESSION_SECRET` and `SUPABASE_DATABASE_URL`, but has **no `PRISM_MEMBER_EVENTS_TOKEN`**. Until it is set, `/api/webhooks/member-events` answers 503 and Overview shows **Member Worker not connected**. Only key names were checked; no values were read.

| Where | Setting | Value |
| --- | --- | --- |
| Discord Developer Portal → Bot | Server Members Intent | On. Bots in 100 or more servers need Discord's approval for this privileged intent. |
| Discord server | Prism's role | View Channel and Send Messages in the welcome and goodbye channels, plus Embed Links for embed rules |
| Vercel → prism-bot → Settings → Environment Variables (Production) | `PRISM_MEMBER_EVENTS_TOKEN` | A new random value of 32 or more characters, for example from `openssl rand -hex 32`. Mark it Sensitive. |
| Vercel | Redeploy | Environment changes apply only to new deployments. Redeploy the current Production deployment after adding the key. |
| Worker host | `DISCORD_BOT_TOKEN` | The same bot token Vercel uses |
| Worker host | `PRISM_MEMBER_EVENTS_TOKEN` | Exactly the same value as on Vercel |
| Worker host | `PRISM_MEMBER_EVENTS_ORIGIN` | `https://prism-bot-community.vercel.app` (HTTPS is required; the worker refuses `http://`) |

Generate the token on your own machine and paste it straight into Vercel and the host's secret store. Do not put it in Git, chat, issues or the README.

### Running the member worker on a host

The member worker needs a host that stays online and keeps an outbound WebSocket open. Vercel functions cannot host it. Any small always-on container or VM with Node.js 24 works.

- **Docker Compose:** store the Worker settings from the checklist in a file readable only by the deployment account, such as `/etc/prism/member-worker.env`. From `apps/voice-worker`, run:

  ```sh
  docker compose -p prism-members --env-file /etc/prism/member-worker.env -f compose.members.yaml up -d --build
  docker compose -p prism-members --env-file /etc/prism/member-worker.env -f compose.members.yaml logs --tail=50 members
  ```

  The service uses no public ports. The Member Worker checks its environment at startup and exits with a message naming the variable to fix; `PRISM_MEMBER_MESSAGE_CONTENT` accepts only `true` or `false`. Enable `PRISM_MEMBER_MESSAGE_CONTENT=true` and the corresponding Discord intent only for features that read chat text.

- **Node directly:** `npm ci && npm run build`, then run `npm run start:members` under systemd, pm2 or the host's process manager.

Run exactly one member worker for the bot. Two copies would forward every join twice; the web relay stores each join once by its event key, but leaves use a random key and would be counted twice.

### Verify the connection

1. The worker log shows `Prism member worker connected.` A missing variable stops it at start with `Configure the Discord bot and member events relay.`, and a non-HTTPS origin with `Member events relay requires HTTPS.`
2. Open Dashboard → Overview → Server status. **Member Worker** shows **Needs setup** until Vercel has the relay token. The current worker reports its Discord connection on the existing authenticated giveaway check every minute. After starting it, allow one minute and reload the page. **Awaiting first report** means a configured relay has received no health sample. **Disconnected** means the worker reported a lost Discord connection. **Report expired** means its last sample is over three minutes old. **Unavailable** means the dashboard could not read the report. Older worker builds can continue to send events but must be updated to report their health. The report covers the worker process. Verify delivery in the target guild separately.
3. Save and enable a Welcome rule and a Goodbye rule pointing at a test channel, then join and leave the test server with an ordinary account. Check the welcome DM with a separate rule and an account that allows DMs from server members.
4. Overview → Members should show the join and the leave for the last 7 days.

### Verify Verification and Sticky Messages in the same guild

1. Use a test text channel and a standard role named `Verified`. Give Prism **Manage Roles** and put its highest role above `Verified`. The person publishing the panel also needs permission to grant that role. Both Prism and the publisher need access to the test channel.
2. In **Verification**, publish an **Accept rules** panel for `Verified`. Use a regular member without that role to click the button, then check the member's roles in Discord. Click a second time and confirm the role remains assigned.
3. In **Sticky Messages**, save a test message in the same channel with a 60-second cooldown. Send a message from the regular member and confirm Prism posts a copy. Send another message during the cooldown and verify it does not create a copy. After the cooldown, send a third message and verify that Prism posts a new copy and removes the previous one. A newly configured rule can take up to five minutes to reach the worker's cache.
4. Disable the test sticky and remove the test messages or test role if the guild no longer needs them.

### Troubleshooting

| Worker log message | Meaning |
| --- | --- |
| `Prism could not sign in to the member gateway.` | Wrong bot token, or Server Members Intent is off |
| `Prism member relay is unavailable or misconfigured.` | The relay answered 401 (tokens differ) or 503 (Vercel lacks the token, or was not redeployed) |
| `Prism could not confirm a member message delivery.` | Discord rejected or rate limited a send after one retry; check the channel permissions |
| `Prism could not connect to the member relay.` | The host cannot reach the web origin |

The worker forwards join and leave events with no database credential. It caps forwarding at 12 events per server in a minute and 24 concurrent requests to avoid a notification flood. Discord may reject DMs when the recipient limits them.

## Server logs, auto roles and raid protection

The same member worker also forwards the Discord events behind **Dashboard → Moderation → Server logs / Raid protection** and **Welcome & Goodbye → Refract · Auto roles**. No extra process is needed.

- **Events forwarded:** member join and leave, member role changes, message edits and deletions, and channel create, update (rename or move) and delete. Message, role and channel events are only forwarded for servers whose log settings ask for them; the relay tells the worker, and the worker remembers the answer for five minutes.
- **Message text:** off by default. To include the text of edited and deleted messages in the log channel, enable **Message Content Intent** in the Developer Portal and set `PRISM_MEMBER_MESSAGE_CONTENT=true` on the worker. Text is clipped to 1,000 characters, posted once to the log channel, and never written to the database. Without it, logs show who edited or deleted a message and where.
- **Limits:** 12 member events and 60 log events per server per minute, 24 requests in flight. The worker keeps up to 100 recent messages per channel in memory so it can show the text of a deleted message.
- **Delayed auto roles:** the worker holds the timer (up to 60 minutes, 2,000 pending at most). A worker restart before the delay ends drops that assignment; the member keeps no role and the dashboard records nothing for it.
- **Permissions Prism needs:** Manage Roles with its role above every auto role; Timeout Members, Kick Members or Ban Members for the raid action you choose; Manage Server for the invite pause (lockdown) and for syncing protected roles into Prism's AutoMod rules; View Channel, Send Messages and Embed Links in the log channel.

## Light levels, Rays autoresponders and giveaways

The member worker also feeds **Community → Light · Levels**, **Rays · Autoresponders** and the automatic end of **Giveaways**. No extra process or environment variable is needed.

- **Messages forwarded:** only messages that can earn Light (once per member per cooldown, checked again in the database) or that match an autoresponder trigger. The relay sends each server's XP cooldown and trigger list with every answer, and the worker keeps them for five minutes. The first message from a server the worker has not heard about is forwarded once as a probe.
- **Trigger matching needs message text:** turn on **Message Content Intent** and `PRISM_MEMBER_MESSAGE_CONTENT=true`, the same switch as server logs. Without it, Light still works but autoresponders never match. Message text is matched in the worker and never sent to the relay.
- **Limits:** 120 message events per server per minute, sharing the 24 in-flight requests.
- **Giveaways:** about once a minute the worker calls `/api/webhooks/community-tick` with the same relay token. The web app ends giveaways whose time is up; each draw happens once even if calls overlap. Without the worker, staff end giveaways with **End now** in the dashboard.
- **Ticket buttons, giveaway entries, `/rank` and custom commands** go through Discord interactions to `/api/discord/interactions` on the web app, not through the worker.

## Chambers, Starboard, scheduled messages, auto delete and Anti-nuke

The member worker also feeds the Wave 3 server tools. No extra process or environment variable is needed, but the worker now asks Discord for three more gateway intents: **GuildVoiceStates**, **GuildMessageReactions** and **GuildModeration**. These are not privileged, so nothing changes in the Developer Portal.

- **Chambers (private voice rooms):** voice joins, moves and leaves are forwarded only for servers with Chambers on. Joining the lobby creates one room per member and moves them in; the room is deleted once it is empty. Prism needs **Manage Channels** and **Move Members**, plus **Manage Roles** for `/chamber lock`.
- **Starboard:** reaction adds and removes are batched for 3 seconds per message before they are forwarded. Prism needs **Read Message History** in watched channels and **Send Messages** and **Embed Links** in the board channel. Copying the message text needs Message Content, the same switch as server logs.
- **Anti-nuke:** the worker forwards audit log entries for channel delete, role delete, ban, kick, webhook create and bot add. Prism needs **View Audit Log**, and **Manage Roles** if the dashboard is set to strip roles. The default mode only posts an alert; Prism never bans.
- **Scheduled messages, `/remind` and auto delete** run from the same `/api/webhooks/community-tick` call the worker makes every minute. Auto delete needs **Manage Messages** and **Read Message History** in each channel.
- **Limits:** 120 forwarded tool events per server per minute, sharing the 24 in-flight requests. Run one worker only.
- **`/shards`, `/profile`, `/chamber` and `/remind`** go through Discord interactions on the web app, not through the worker.

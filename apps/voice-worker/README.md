# Prism Workers

Everything Prism runs outside Vercel, started with one command. Vercel keeps the website, the dashboard and every slash command; these processes need a machine that stays online:

| Service | What it powers |
| --- | --- |
| `members` | Welcome/Goodbye, auto roles, server logs, raid protection, anti-nuke, honeypot, invites, levels (XP), autoresponders, starboard, sticky messages, reaction roles, chambers, and the once-a-minute scheduler (giveaway draws, scheduled messages, `/remind`, auto delete, counters, live-alert queue and YouTube checks) |
| `music` | `/play` and the other music commands, the music room from `/setup` (members type a song name there to play it), `/tts` (reads the chat aloud, Thai voice by default) and the dashboard music controls |
| `lavalink` | The audio server Music plays through (Lavalink 4.2.2, DAVE voice encryption, no public port) |

Prism uses **slash commands only** (`/play`, `/rank`, `/help` …). There are no `!` prefix commands.

## Start everything

On an always-on machine with Docker (a small VPS or a home server):

1. Discord Developer Portal → Bot: turn on **Server Members Intent** and **Message Content Intent** (Message Content lets autoresponders match text and logs show edited/deleted text).
2. In `apps/voice-worker`, run `./setup.sh`. It asks for the bot token, optional server IDs to limit music to (empty means every server the bot is in) the website's Supabase connection string (Supabase → Connect → Session pooler) and your own Lavalink node (leave it empty to run Lavalink in the same stack), creates `.env` (mode 600) with fresh shared secrets, and prints the three values to add on Vercel.
3. On Vercel (Production) add `PRISM_MEMBER_EVENTS_TOKEN` and `PRISM_SHARD_STATUS_TOKEN` exactly as printed, then redeploy.
4. `docker compose up -d --build`, then `docker compose logs --tail=50 members music`. The bundled Lavalink takes about a minute to start; Music waits for it.

Database changes need no manual step: every Vercel production build applies new files from `supabase/migrations` first (see `apps/web/scripts/migrate.ts`).
5. Optional, once: from `apps/web`, `DISCORD_APPLICATION_ID=… DISCORD_BOT_TOKEN=… node scripts/register-global-commands.mjs` registers `/help`, `/ping` and `/status` and removes any older global command.
6. In the dashboard, open **Setup & permissions**: Member Worker and Music should show ready within a minute. Turn on Music in **Dashboard → Music** to add `/music` to a server.

Still optional after this: Live alerts need `TWITCH_CLIENT_ID`, `TWITCH_CLIENT_SECRET`, `TWITCH_EVENTSUB_SECRET`, `YOUTUBE_DATA_API_KEY` or `TIKTOK_LIVE_RELAY_SECRET` on Vercel for the platforms you use.

Run exactly one copy of this stack per bot token. Two copies would answer every event twice.

### When the bot goes offline

The dashboard (**Setup & permissions**) and `/status` say "worker offline" when no report arrived for a few minutes. Slash commands keep answering, because Vercel handles them, but music, member events, logs and levels stop.

- **Docker is not running** (after a restart, or Docker Desktop was quit): open Docker Desktop. Each service uses `restart: unless-stopped`, so the stack starts again with it; `docker compose up -d` here if it doesn't. Docker Desktop → Settings → General → *Start Docker Desktop when you sign in* does this after every restart, if you want that.
- **On a computer you also use day to day**: the three services need about 600 MB of memory and little CPU. Docker Desktop → Settings → Resources at 4 CPUs and 4 GB leaves them plenty and keeps Docker from taking over the machine (its default is every core).
- **A fresh copy of the project** (cloned again, folder replaced): `.env` is not in git, so it is gone. Run `./setup.sh` again, put the two new tokens it prints on Vercel, redeploy, then `docker compose up -d --build`. Answers that look wrong (empty, a web address instead of `postgresql://…`, `[YOUR-PASSWORD]` left in, a Lavalink node this computer can't reach) are asked again, not saved.
- **Music commands get no answer while the worker is online** (dashboard → Setup & permissions shows "Music requests reach the Music Worker" failing, `docker compose logs --tail=20 music` shows `28P01: password authentication failed`): the database password in `PRISM_MUSIC_DATABASE_URL` is wrong. Run `./music-database-login.sh` here. It gives the worker its own database login (`prism_music_worker`, which can only use the music queue, playlists and activity counts), so you never need the website's password: it copies one `alter role …` line for Supabase → SQL Editor, tests the login from inside Docker, then saves it and restarts music.
- **Your own Lavalink node can't be reached**: `curl http://<node>:2333/version` from this computer must answer. 100.x addresses need Tailscale running here, and the node must be running Lavalink. To use the bundled node instead, set `LAVALINK_URL=http://lavalink:2333` and `COMPOSE_PROFILES=lavalink` in `.env` (keep `LAVALINK_PASSWORD`, any 8+ characters), then `docker compose up -d`.

The worker keeps a Discord Gateway connection and hands voice playback to Lavalink through the [Moodenglink](https://github.com/Moodeng-LAB/moodenglink) client (pinned to 1.11.1). Prism keeps its own queue; the client's queue, autoplay and voice retries are off. By default Compose also runs Lavalink: leave the Lavalink question in `./setup.sh` empty and it writes `COMPOSE_PROFILES=lavalink`, `LAVALINK_URL=http://lavalink:2333` and a random `LAVALINK_PASSWORD`, so `docker compose up -d --build` starts the members worker, the music worker and Lavalink together (Lavalink has no published port). To use your own node instead, for example one on Tailscale, answer with its URL and password; Compose then skips its own Lavalink. Use TLS outside a trusted network. That node must enable the HTTP source for `/tts` (`lavalink.server.sources.http: true`; the speech comes from Google Translate's voice) and SoundCloud (and hold the same `/media` files if you use the catalog). Prism searches SoundCloud and plays local catalog files only; links and other sources are refused. `/play` takes a song title (letters, numbers and simple punctuation, up to 120 characters) or a catalog ID.

## Local Lavalink for testing

`lavalink/application.yml` is the config the bundled Lavalink uses. `lavalink/compose.yaml` still runs that node on its own for local tests outside the main stack. It runs Lavalink 4 with the YouTube, LavaSrc and Soundy (SoundCloud) plugins, and listens on `127.0.0.1:2333` only.

```bash
cd lavalink
docker compose up -d        # first start downloads the plugins; wait for "healthy"
```

Then set `LAVALINK_URL=http://127.0.0.1:2333` and `LAVALINK_PASSWORD=prism-local` in the worker's `.env` (to change the password, put `LAVALINK_PASSWORD=...` in `lavalink/.env`, which is git-ignored). Spotify is off by default: if you have a Spotify app, put `SPOTIFY_ENABLED=true`, `SPOTIFY_CLIENT_ID` and `SPOTIFY_CLIENT_SECRET` in `lavalink/.env`, then `docker compose up -d --force-recreate`. If the worker itself runs in Docker, `127.0.0.1` points at the worker container: change the port mapping to `"2333:2333"` and use the host's address.

## Songs by name and by link

`/play` takes a song and artist (searched on YouTube, then SoundCloud) or a link from YouTube, YouTube Music,
Spotify, Apple Music or SoundCloud. A playlist or album link plays its chosen or first song. Links to any other
site are refused, so a link can never point the Lavalink node at another host.

The bundled Lavalink (`compose.yaml` and `lavalink/compose.yaml`) is set up already. On **your own Lavalink node**,
install three plugins, then restart Lavalink. Take each version from the plugin's GitHub releases page.

YouTube and LavaSrc go in `application.yml`. Soundy plays SoundCloud: Lavalink's own SoundCloud source can't play
SoundCloud's current HLS AAC streams ([lavaplayer#204](https://github.com/lavalink-devs/lavaplayer/issues/204)).
Soundy is not on a Maven repository, so put `soundy-plugin-<version>.jar` from
https://github.com/lpaiu-cs/soundy-plugin/releases in Lavalink's `plugins` folder yourself, and check it against
the SHA-256 on the release page. The bundled Lavalink does this in `lavalink/plugins-folder.sh`.

```yaml
lavalink:
  plugins:
    - dependency: "dev.lavalink.youtube:youtube-plugin:<version>"     # github.com/lavalink-devs/youtube-source
      snapshot: false
    - dependency: "com.github.topi314.lavasrc:lavasrc-plugin:<version>" # github.com/topi314/LavaSrc
      snapshot: false
  server:
    sources:
      youtube: false        # the built-in YouTube source is replaced by the plugin
      soundcloud: false     # the built-in SoundCloud source is replaced by Soundy
plugins:
  soundy:
    enabled: true
  youtube:
    enabled: true
  lavasrc:
    providers:              # how Spotify and Apple Music songs find audio
      - 'ytsearch:"%ISRC%"'
      - "ytsearch:%QUERY%"
    sources:
      spotify: true
      applemusic: true
    spotify:
      clientId: "..."       # developer.spotify.com → Dashboard → Create app
      clientSecret: "..."
      countryCode: "TH"
    applemusic:
      countryCode: "TH"
```

Check with `curl -H "Authorization: <password>" http://<node>:2333/v4/info`: `sourceManagers` should list
`youtube`, `spotify`, `applemusic` and `soundcloud`, and `plugins` should include `soundy`.

To update Soundy in the bundled Lavalink, change `SOUNDY_VERSION` and `SOUNDY_SHA256` together in
`lavalink/plugins-folder.sh`, then `docker compose up -d --force-recreate lavalink-plugins-folder lavalink`. If the
download fails or the hash doesn't match, Lavalink still starts and only SoundCloud stays off: the
`lavalink-plugins-folder` log says why.

## When YouTube stops playing

YouTube changes how its videos are served every few weeks, so YouTube songs can stop finding or playing while SoundCloud still works. The Music Worker tests a YouTube and a SoundCloud search every 30 minutes and counts failed songs over the last hour. Dashboard → Readiness → Music shows the result.

When the YouTube check warns:

1. Update the plugin. In `lavalink/application.yml` set `dev.lavalink.youtube:youtube-plugin:` to the newest release from https://github.com/lavalink-devs/youtube-source/releases, then restart Lavalink: `docker compose up -d --force-recreate lavalink`.
2. If it still fails, run a remote cipher server ([yt-cipher](https://github.com/kikkia/yt-cipher)) on the same machine and add under `plugins: youtube:` in `lavalink/application.yml`:

   ```yaml
   remoteCipher:
     url: "http://yt-cipher:8001"
     password: "a long random password"
   ```

3. Keep running on a home connection if you can: YouTube blocks many datacenter (VPS) addresses.

Don't log Lavalink in with your own Google account. The plugin's own guide warns the account can be terminated.

If Lavalink stops at start with `Failed to initialize token manager` and `music.apple.com`, the Apple Music source couldn't fetch its token, and that stops the whole node (music and TTS). Set `applemusic: false` under `plugins: lavasrc: sources:` in `lavalink/application.yml` and restart Lavalink; Apple Music links stop working until you turn it back on.

The Lavalink image is pinned to `4.2.2` in `compose.yaml`. Discord requires voice encryption (DAVE) since March 2026, which needs Lavalink 4.2.2 or newer. Change the tag only after testing the newer version.

## Licensed TTS voice

`/tts` speaks with Google Translate's voice by default. It costs nothing, but it is an unofficial service with no licence or guarantee, so it can stop working when Google changes it. For a voice you are allowed to use, add a Google Cloud Text-to-Speech key. Prism then speaks with Cloud TTS and falls back to the Translate voice for any line Cloud TTS can't make.

1. In https://console.cloud.google.com, open your project → **APIs & Services → Library**, search **Cloud Text-to-Speech API** and click **Enable**. Google asks for a billing account; the free monthly allowance covers a normal server.
2. **Credentials → Create credentials → API key**. Edit it: **API restrictions → Restrict key → Cloud Text-to-Speech API**.
3. Add it to this folder's `.env` (never paste it in chat or commit it):

   ```
   GOOGLE_TTS_API_KEY=your key
   ```

4. Restart the worker: `docker compose up -d`.

Cloud TTS answers with audio, not a link, so the music worker keeps each clip in memory for a minute and serves it on port 8090 inside the Compose network. Lavalink fetches it from `http://music:8090`. If you use your own Lavalink node on another machine, set `PRISM_TTS_URL` to an address that node can reach and open that port to it only.

Dashboard → Readiness → TTS & focus room shows which voice is in use, and warns when Cloud TTS lines keep falling back.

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
| --- | --- |
| `/play query:<title or catalog-id>` | Start or queue a track |
| `/queue` | Show the current track and the next tracks |
| `/pause` / `/resume` | Pause or resume the current track |
| `/skip` | Advance to the next track |
| `/stop` | Clear the queue and disconnect |
| `/remove position:<n>` | Remove a queued track |
| `/shuffle` / `/clear` | Shuffle or clear the waiting queue (Manage Server) |

## /music slash command

Discord sends slash commands and button presses to the website, not to this worker. To use `/music` (play, queue, skip, pause, resume, stop, shuffle, clear, remove) and the queue buttons:

1. Apply `supabase/migrations/20261205000300_prism_music_commands.sql` to the website's database.
2. Set `PRISM_MUSIC_DATABASE_URL` on the worker to the same Postgres connection string the website uses. It is required: the worker will not start without it. Keep it in `.env` only.
3. Turn on **Dashboard → Music** for the server. Saving adds `/music` to that server; turning it off removes it.

The website stores each request in `prism.music_commands` (the interaction ID, server, member, command and search text; no interaction token). The worker checks for new requests every 1.5 seconds, for every server the bot is in (or only those in `PRISM_MUSIC_GUILD_IDS` if set), runs them, and writes the reply back; the website then edits the member's private reply. Replies follow the member's Discord language (Thai by default, English for `en`). If no worker takes a request within 15 seconds, the member is told the Music Worker is offline or not set up for the server. Rows are deleted after one day.

## Discord music panel controls

Use the existing `/music` database setup above and apply `20261205000400_prism_music_panel_controls.sql` before operating the panel. Enable Music in Dashboard and from `apps/web`, run `node scripts/register-music-setup.mjs` with the bot credentials and `PRISM_MUSIC_GUILD_IDS` set to the guilds that need `/setup`, then use `/setup` in Discord.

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

- **Docker Compose:** use [Start everything](#start-everything) above; the `members` service is part of the same stack. The service uses no public ports. The Member Worker checks its environment at startup and exits with a message naming the variable to fix; `PRISM_MEMBER_MESSAGE_CONTENT` accepts only `true` or `false`.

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
- **Giveaways:** about once a minute the worker calls `/api/webhooks/community-tick` with the same relay token. The web app ends giveaways whose time is up; each draw happens once even if calls overlap. Without the worker, the scheduled GitHub Action (`.github/workflows/community-tick.yml`) makes the same call every 5 minutes, and staff can still end a giveaway at once with **End now** in the dashboard.
- **Ticket buttons, giveaway entries, `/rank` and custom commands** go through Discord interactions to `/api/discord/interactions` on the web app, not through the worker.

## Chambers, Starboard, scheduled messages, auto delete and Anti-nuke

The member worker also feeds the Wave 3 server tools. No extra process or environment variable is needed, but the worker now asks Discord for three more gateway intents: **GuildVoiceStates**, **GuildMessageReactions** and **GuildModeration**. These are not privileged, so nothing changes in the Developer Portal.

- **Chambers (private voice rooms):** voice joins, moves and leaves are forwarded only for servers with Chambers on. Joining the lobby creates one room per member and moves them in; the room is deleted once it is empty. Prism needs **Manage Channels** and **Move Members**, plus **Manage Roles** for `/voice lock`.
- **Starboard:** reaction adds and removes are batched for 3 seconds per message before they are forwarded. Prism needs **Read Message History** in watched channels and **Send Messages** and **Embed Links** in the board channel. Copying the message text needs Message Content, the same switch as server logs.
- **Anti-nuke:** the worker forwards audit log entries for channel delete, role delete, ban, kick, webhook create and bot add. Prism needs **View Audit Log**, and **Manage Roles** if the dashboard is set to strip roles. The default mode only posts an alert; Prism never bans.
- **Scheduled messages, `/remind` and auto delete** run from the same `/api/webhooks/community-tick` call: every minute from the worker, or every 5 minutes from the scheduled GitHub Action when the worker is off. Auto delete needs **Manage Messages** and **Read Message History** in each channel.
- **Limits:** 120 forwarded tool events per server per minute, sharing the 24 in-flight requests. Run one worker only.
- **`/shards`, `/profile`, `/voice` and `/remind`** go through Discord interactions on the web app, not through the worker.

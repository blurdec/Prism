# Prism Music Worker

The worker keeps a Discord Gateway connection on a persistent host and hands voice playback to **Lavalink 4.2.2**. Lavalink negotiates Discord voice encryption with DAVE. The worker relays the Discord voice session ID, endpoint, token, and channel ID through Shoukaku. Vercel continues to own slash interactions. This service uses prefix commands to avoid acknowledging the same command twice.

## Start with Docker Compose

1. Enable **Message Content Intent** in Discord Developer Portal → Bot. Add Prism to the servers you want to use, with **View Channel**, **Send Messages**, **Read Message History**, **Connect**, and **Speak** in the relevant channels.
2. In `apps/voice-worker`, copy `.env.example` to `.env`. Set the worker's `DISCORD_BOT_TOKEN`, the permitted guild IDs in `PRISM_MUSIC_GUILD_IDS`, and one strong `LAVALINK_PASSWORD` shared by both containers. You can generate a URL-safe password with `openssl rand -hex 24`. For Compose, keep `LAVALINK_URL=http://lavalink:2333`.
3. Run `docker compose up -d --build`. Run one Gateway worker for this bot token on a host with outbound HTTPS, WebSocket, and voice UDP access. The worker checks the Lavalink version before starting and allows stable v4 releases from 4.2.2 onward.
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

## Gateway shard status

Apply `supabase/migrations/20261202000300_prism_gateway_status.sql` to the same database used by the website. Set `PRISM_SHARD_STATUS_TOKEN` to the same random 64-character hexadecimal value on the worker and website. Set `PRISM_SHARD_STATUS_ORIGIN` on the worker to the website’s HTTPS origin.

The single Gateway worker reports its shard IDs, connection state, heartbeat latency, and available server counts every 30 seconds. The status page marks a snapshot stale after 90 seconds. Server ID lookup runs in the browser. No guild IDs, names or member records are published.

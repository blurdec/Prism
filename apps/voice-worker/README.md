# Prism Music Worker

This Node.js service keeps a Discord Gateway connection and joins voice channels. Run one instance on a persistent Linux host with outbound HTTPS, WebSocket, and Discord voice UDP access. The Vercel website continues to own HTTP slash interactions. This worker uses prefix messages, so the two services can use the same Discord application without trying to acknowledge the same interaction.

## Setup

1. In Discord Developer Portal → Bot, enable **Message Content Intent**. The worker listens to guild messages and voice states. Install the bot into the permitted servers with **View Channel**, **Send Messages**, **Read Message History**, **Connect**, and **Speak** in the relevant channels. Administrator is unnecessary.
2. Prepare a catalog directory containing a JSON array named `catalog.json` and the corresponding audio files. Use audio that the server has permission to stream. Track IDs accept lowercase letters, numbers, and hyphens.

   ```json
   [
     { "id": "community-intro", "title": "Community Intro", "file": "community-intro.ogg" }
   ]
   ```

   Files must be stereo Ogg Opus at 48 kHz. Convert an existing audio file with FFmpeg, then add the result to the catalog directory.

   ```sh
   ffmpeg -i input.wav -vn -c:a libopus -ar 48000 -ac 2 community-intro.ogg
   ```

3. Copy `.env.example` to an ignored `.env` file. Set `DISCORD_BOT_TOKEN` and the comma-separated allowed server IDs in `PRISM_MUSIC_GUILD_IDS`. Keep the token in the worker environment. It is different from the Discord OAuth client secret and must stay private.
4. From the repository root, build and run the container with the catalog mounted read-only. Put `.env` in `apps/voice-worker/` and use your catalog directory. The container runs as the Node user (UID 1000), which needs read access to the catalog and audio files.

   ```sh
   docker build -t prism-music apps/voice-worker
   docker run --rm --init --read-only --env-file apps/voice-worker/.env \
     --mount "type=bind,source=/absolute/path/to/catalog,target=/media,readonly" \
     prism-music
   ```

For local development with Node.js 24.17 or newer, run `npm ci` and `npm test` in this directory, then launch with `node --env-file=.env dist/src/index.js`. Set `PRISM_MUSIC_CATALOG` to the local catalog path. The worker exits at startup if DAVE cannot load, configuration is missing, or the catalog is invalid.

## Commands

- `!prism list` shows catalog IDs.
- `!prism play community-intro` joins your voice channel and starts or queues a track.
- `!prism queue` shows the current and upcoming tracks.
- `!prism skip` advances playback.
- `!prism stop` clears the queue and disconnects.

Playback controls apply in the bot’s current voice channel. The track requester or a member with Manage Server can skip or stop. The bot disconnects after 30 seconds of inactivity. Catalog tracks are local files, and queue state is in memory. Catalog changes take effect on restart. Use one Gateway worker per bot token for this deployment.

The npm package versions pin `@discordjs/voice` and `@snazzah/davey` and enable DAVE in voice connections. For out-of-band setup and reference, see the [discord.js voice documentation](https://discord.js.org/docs/packages/voice/0.19.2) and the [Discord Gateway intent documentation](https://docs.discord.com/developers/events/gateway#privileged-intents).

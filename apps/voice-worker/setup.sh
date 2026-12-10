#!/usr/bin/env bash
# Creates apps/voice-worker/.env for all Prism workers and prints what to add on Vercel.
# Run once on the machine that will host the workers:  ./setup.sh   then   docker compose up -d --build
set -euo pipefail
cd "$(dirname "$0")"

if [ -e .env ]; then
  echo ".env already exists. Delete or rename it to run setup again." >&2
  exit 1
fi
command -v openssl >/dev/null || { echo "openssl is required." >&2; exit 1; }

ask() { # ask VAR "Question" [secret]
  local answer
  if [ "${3:-}" = secret ]; then read -rsp "$2: " answer; echo; else read -rp "$2: " answer; fi
  printf -v "$1" '%s' "$answer"
}

echo "Prism worker setup. Values stay on this machine."
echo
ask BOT_TOKEN "Discord bot token (Developer Portal → Bot → Reset Token)" secret
ask GUILDS "Limit music to these server IDs, comma-separated [empty: every server the bot is in]"
ask DATABASE_URL "Supabase Postgres connection string (Connect → Session pooler, with password)" secret
ask SITE "Prism website [https://prism-bot-community.vercel.app]"
ask LAVALINK_URL "Your own Lavalink node, e.g. http://100.87.0.1:2333 [empty: run one here with Docker]"
if [ -n "$LAVALINK_URL" ]; then ask LAVALINK_PASSWORD "Lavalink password" secret; fi
SITE=${SITE:-https://prism-bot-community.vercel.app}
SITE=${SITE%/}

case "$SITE" in https://*) ;; *) echo "The website must start with https://" >&2; exit 1 ;; esac
case "$DATABASE_URL" in postgres://*|postgresql://*) ;; *) echo "The connection string must start with postgres://" >&2; exit 1 ;; esac
[ -n "$BOT_TOKEN" ] || { echo "The bot token is required." >&2; exit 1; }
[ -z "$GUILDS" ] || [[ "$GUILDS" =~ ^[0-9]{17,20}(,[0-9]{17,20})*$ ]] || { echo "Enter server IDs as numbers separated by commas." >&2; exit 1; }

MEMBER_TOKEN=$(openssl rand -hex 32)
SHARD_TOKEN=$(openssl rand -hex 32)
PROFILES=
if [ -z "$LAVALINK_URL" ]; then
  # Lavalink runs next to the workers (compose profile "lavalink"), reachable only on the Compose network.
  LAVALINK_URL=http://lavalink:2333
  LAVALINK_PASSWORD=$(openssl rand -hex 24)
  PROFILES=lavalink
fi
LAVALINK_URL=${LAVALINK_URL%/}
[[ "$LAVALINK_URL" =~ ^https?://[^/@]+$ ]] || { echo "Enter the Lavalink node as http://host:port with no path." >&2; exit 1; }
[ ${#LAVALINK_PASSWORD} -ge 8 ] || { echo "The Lavalink password must have at least 8 characters." >&2; exit 1; }

umask 077
cat > .env <<EOF
DISCORD_BOT_TOKEN=$BOT_TOKEN
PRISM_MUSIC_GUILD_IDS=$GUILDS
PRISM_MEMBER_EVENTS_ORIGIN=$SITE
PRISM_SHARD_STATUS_ORIGIN=$SITE
PRISM_MEMBER_EVENTS_TOKEN=$MEMBER_TOKEN
PRISM_SHARD_STATUS_TOKEN=$SHARD_TOKEN
PRISM_MUSIC_DATABASE_URL=$DATABASE_URL
PRISM_MEMBER_MESSAGE_CONTENT=true
LAVALINK_URL=$LAVALINK_URL
LAVALINK_PASSWORD=$LAVALINK_PASSWORD
COMPOSE_PROFILES=$PROFILES
EOF
mkdir -p media

cat <<EOF

Saved .env (readable only by you).

1. Vercel → prism-bot → Settings → Environment Variables (Production), add as Sensitive:
     PRISM_MEMBER_EVENTS_TOKEN = $MEMBER_TOKEN
     PRISM_SHARD_STATUS_TOKEN  = $SHARD_TOKEN
     PRISM_MUSIC_GUILD_IDS     = $GUILDS
   Then redeploy Production (new variables apply only to new deployments).

2. Discord Developer Portal → Bot: turn on Server Members Intent and Message Content Intent.

3. Start everything:  docker compose up -d --build
   Check:             docker compose logs --tail=50 members music
   (Lavalink, when it runs here, takes about a minute to start; Music waits for it.)

4. Optional, once: register /help, /ping and /status (replaces any older global commands):
     cd ../web && DISCORD_APPLICATION_ID=<app id> DISCORD_BOT_TOKEN=<token> node scripts/register-global-commands.mjs
EOF

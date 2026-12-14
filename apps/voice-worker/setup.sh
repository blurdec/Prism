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

trim() { local s=$1; s=${s#"${s%%[![:space:]]*}"}; s=${s%"${s##*[![:space:]]}"}; printf '%s' "$s"; }
unquote() { # pasted values often come wrapped in quotes or spaces
  local s; s=$(trim "$1")
  case "$s" in \"*\"|\'*\') s=${s:1:${#s}-2} ;; esac
  trim "$s"
}
ask() { # ask VAR "Question" [secret]
  local answer
  if [ "${3:-}" = secret ]; then read -rsp "$2: " answer; echo; else read -rp "$2: " answer; fi
  printf -v "$1" '%s' "$(unquote "$answer")"
}
problem() { echo "  $*" >&2; } # a wrong answer asks the same question again; secrets are never echoed
lavalink_reply() { curl -s -m 8 -o /dev/null -w '%{http_code}' -H "Authorization: $2" "$1/v4/info" 2>/dev/null || true; }

echo "Prism worker setup. Values stay on this machine. Secret answers don't show while you type or paste."
echo

token_re='^[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$'
while :; do
  ask BOT_TOKEN "Discord bot token (the same one as DISCORD_BOT_TOKEN on Vercel)" secret
  BOT_TOKEN=${BOT_TOKEN#Bot }
  if [ -z "$BOT_TOKEN" ]; then problem "Nothing was pasted. Copy the token, then paste it and press Enter."
  elif ! [[ $BOT_TOKEN =~ $token_re ]]; then problem "That isn't a bot token: it has three parts separated by dots. Copy it again from Developer Portal → Bot."
  else break; fi
done

guilds_re='^[0-9]{17,20}(,[0-9]{17,20})*$'
while :; do
  ask GUILDS "Limit music to these server IDs, comma-separated [empty: every server the bot is in]"
  GUILDS=${GUILDS// /}
  if [ -z "$GUILDS" ] || [[ $GUILDS =~ $guilds_re ]]; then break; fi
  problem "Enter server IDs as numbers separated by commas, or leave it empty."
done

while :; do
  ask DATABASE_URL "Supabase connection string, starting postgresql:// (Connect → Session pooler → URI, with your password)" secret
  DATABASE_URL=$(unquote "${DATABASE_URL#psql }")
  case "$DATABASE_URL" in
    '') problem "Nothing was pasted. In Supabase: Connect → Session pooler → copy the line that starts with postgresql://" ;;
    *'[YOUR-PASSWORD]'*) problem "Replace [YOUR-PASSWORD] in it with your database password, then paste it again." ;;
    postgres://*@*|postgresql://*@*) break ;;
    postgres://*|postgresql://*) problem "It has no user and password. Copy the Session pooler URI again and put your database password in it." ;;
    http://*|https://*) problem "That's a web address, not the connection string. In Supabase: Connect → Session pooler → copy the line that starts with postgresql://" ;;
    *) problem "The connection string must start with postgresql:// (Supabase → Connect → Session pooler → URI)." ;;
  esac
done

while :; do
  ask SITE "Prism website [https://prism-bot-community.vercel.app]"
  SITE=${SITE:-https://prism-bot-community.vercel.app}
  SITE=${SITE%/}
  case "$SITE" in https://*) break ;; *) problem "The website must start with https://" ;; esac
done

PROFILES=
while :; do
  ask LAVALINK_URL "Your own Lavalink node, e.g. http://100.87.0.1:2333 [empty: run one here with Docker]"
  LAVALINK_URL=${LAVALINK_URL%/}
  if [ -z "$LAVALINK_URL" ]; then
    # Lavalink runs next to the workers (compose profile "lavalink"), reachable only on the Compose network.
    LAVALINK_URL=http://lavalink:2333
    LAVALINK_PASSWORD=$(openssl rand -hex 24)
    PROFILES=lavalink
    break
  fi
  if ! [[ $LAVALINK_URL =~ ^https?://[^/@]+$ ]]; then problem "Enter the node as http://host:port with no path, or leave it empty."; continue; fi
  ask LAVALINK_PASSWORD "Lavalink password" secret
  if [ ${#LAVALINK_PASSWORD} -lt 8 ]; then problem "The Lavalink password must have at least 8 characters."; continue; fi
  case "$(lavalink_reply "$LAVALINK_URL" "$LAVALINK_PASSWORD")" in
    200) break ;;
    401|403) problem "$LAVALINK_URL rejected that password." ;;
    000) problem "Can't reach $LAVALINK_URL from this computer. Check the node is running and this computer is on its network (100.x addresses need Tailscale here)." ;;
    *) problem "$LAVALINK_URL answered, but not like a Lavalink v4 node." ;;
  esac
  ask KEEP "Use it anyway? [y/N] (N: ask again; leave the node empty to run Lavalink here)"
  [[ $KEEP =~ ^[Yy] ]] && break
done

MEMBER_TOKEN=$(openssl rand -hex 32)
SHARD_TOKEN=$(openssl rand -hex 32)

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

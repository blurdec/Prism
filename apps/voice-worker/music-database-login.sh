#!/usr/bin/env bash
# Gives the Music Worker its own database login (prism_music_worker, migration 20261214000100), so this computer
# never needs the website's database password. Run once in apps/voice-worker while the workers run:
#   ./music-database-login.sh
# It makes a random password, copies one SQL line for the Supabase SQL Editor, tests the login from inside Docker,
# then saves PRISM_MUSIC_DATABASE_URL in .env and restarts the music worker. Secrets are never printed.
set -euo pipefail
umask 077
cd "$(dirname "$0")"

[ -f .env ] || { echo "No .env here. Run ./setup.sh first." >&2; exit 1; }
command -v openssl >/dev/null || { echo "openssl is required." >&2; exit 1; }
docker compose ps --status running --services 2>/dev/null | grep -qx music || { echo "Start the workers first: docker compose up -d" >&2; exit 1; }

clean() { local s=$1; s=${s#"${s%%[![:space:]]*}"}; s=${s%"${s##*[![:space:]]}"}; s=${s#\"}; s=${s%\"}; s=${s#\'}; s=${s%\'}; printf '%s' "$s"; }

# Host, port, database and project id come from a Supabase connection string; its password is not used.
split_url() { # sets HOSTPORT, DBPATH, REF from $1; returns 1 if it isn't a postgres URL with a host
  local rest=${1#*://} userinfo user
  case "$1" in postgres://*|postgresql://*) ;; *) return 1 ;; esac
  [[ $rest == *@* ]] || return 1
  userinfo=${rest%@*}; user=${userinfo%%:*}
  rest=${rest##*@}; HOSTPORT=${rest%%/*}
  DBPATH=postgres; [[ $rest == */* ]] && DBPATH=${rest#*/}; DBPATH=${DBPATH%%\?*}; DBPATH=${DBPATH:-postgres}
  REF=; [[ $user == *.* ]] && REF=${user#*.}
  [ -n "$HOSTPORT" ]
}

current=$(grep -E '^PRISM_MUSIC_DATABASE_URL=' .env | cut -d= -f2- || true)
if ! split_url "$(clean "$current")" || { [[ $HOSTPORT == *.pooler.supabase.com* ]] && [ -z "$REF" ]; }; then
  while :; do
    read -rp "Paste the Session pooler connection string from Supabase → Connect ([YOUR-PASSWORD] can stay): " pasted
    split_url "$(clean "$pasted")" && { [[ $HOSTPORT != *.pooler.supabase.com* ]] || [ -n "$REF" ]; } && break
    echo "  That isn't it. It starts with postgresql://postgres.<project id>:" >&2
  done
fi

# The pooler needs the project id in the user name; a direct connection uses the role name alone.
user=prism_music_worker
[[ $HOSTPORT == *.pooler.supabase.com* ]] && user="prism_music_worker.$REF"
password=$(openssl rand -hex 24)
url="postgresql://$user:$password@$HOSTPORT/$DBPATH"
statement="alter role prism_music_worker with login password '$password';"

# Same URL handling and TLS as the worker, then one read of each table it uses.
TEST='
const postgres = (await import("/app/node_modules/postgres/src/index.js")).default
const { databaseTls } = await import("/app/dist/src/database-tls.js")
const { readMusicQueueUrl } = await import("/app/dist/src/commands.js")
let input = ""; for await (const chunk of process.stdin) input += chunk
const url = readMusicQueueUrl({ PRISM_MUSIC_DATABASE_URL: input.trim() })
const sql = postgres(url, { ssl: databaseTls(new URL(url).hostname), prepare: false, max: 1, connect_timeout: 10, fetch_types: false })
try {
  await sql`select count(*) from prism.music_commands`
  await sql`select count(*) from prism.music_playlists`
  await sql`select count(*) from prism_community.activity_daily`
  console.log("OK")
} catch (error) { console.log(error.code || error.errno || "ERROR") }
await sql.end({ timeout: 3 }).catch(() => {})
'

copied=no
if command -v pbcopy >/dev/null; then printf '%s' "$statement" | pbcopy && copied=yes
elif command -v wl-copy >/dev/null; then printf '%s' "$statement" | wl-copy && copied=yes
elif command -v xclip >/dev/null; then printf '%s' "$statement" | xclip -selection clipboard && copied=yes; fi

echo
echo "1. Supabase → your Prism project → SQL Editor → New query."
if [ $copied = yes ]; then
  echo "2. Paste (it's on your clipboard: one 'alter role prism_music_worker …' line) and click Run."
else
  echo "2. Paste this line and click Run:"; echo; echo "   $statement"; echo
fi
echo "   It should say: Success. No rows returned. Then close that query tab without saving it."
while :; do
  echo
  read -rp "3. Press Enter here once it ran. " _
  echo "   Testing the login from inside Docker..."
  result=$(printf '%s' "$url" | docker compose exec -T music node --input-type=module -e "$TEST" 2>/dev/null | tail -1)
  case "$result" in
    OK) break ;;
    28P01|28000|XX000) echo "   Not signed in yet. Run the line in the SQL Editor (paste it again if needed), then press Enter." >&2
                 [ $copied = yes ] && printf '%s' "$statement" | pbcopy 2>/dev/null || true ;;
    42501|42P01|3F000) echo "   The login works but can't read the music tables ($result). Deploy the website first: migration 20261214000100 adds the access." >&2 ;;
    *) echo "   The test failed (${result:-no answer}). Is Docker running?" >&2 ;;
  esac
done

cp -p .env .env.before-music-login && chmod 600 .env.before-music-login
URL=$url awk '/^PRISM_MUSIC_DATABASE_URL=/ { print "PRISM_MUSIC_DATABASE_URL=" ENVIRON["URL"]; next } { print }' .env > .env.tmp
mv .env.tmp .env
[ $copied = yes ] && printf '' | pbcopy 2>/dev/null || true
echo "   Login works. Saved (the previous .env is in .env.before-music-login). Restarting the music worker..."
docker compose up -d --force-recreate --no-build music 2>&1 | tail -1
echo
echo "Done. The music worker now uses its own login."

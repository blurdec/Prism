#!/bin/sh
# Runs once as root before Lavalink starts (the lavalink-plugins-folder service in both compose files).
#
# 1. The plugins volume starts owned by root and Lavalink runs as a normal user, so it could not save the plugins
#    it downloads ("plugins/youtube-plugin-....jar (Permission denied)"). Open the folder.
# 2. Install Soundy, which plays SoundCloud. Lavalink's own SoundCloud source can't play SoundCloud's current
#    HLS AAC streams (lavalink-devs/lavaplayer#189, #204), and Soundy is not on a Maven repository that
#    lavalink.plugins can download from, so it is fetched here from its GitHub release and checked against a
#    pinned SHA-256. To update: change the version and hash together (the hash is on the release page).
#    A failed download only leaves SoundCloud off; Lavalink still starts with YouTube, Spotify and TTS.
set -eu

DIR=/opt/Lavalink/plugins
SOUNDY_VERSION=1.1.1
SOUNDY_SHA256=1fd0c2f41f214ffb8b33fe744584b1efbbe14edbd31ef7c4cb73f7fd4df4f5ac
SOUNDY_URL="https://github.com/lpaiu-cs/soundy-plugin/releases/download/v$SOUNDY_VERSION/soundy-plugin-$SOUNDY_VERSION.jar"

chmod 0777 "$DIR"

jar="$DIR/soundy-plugin-$SOUNDY_VERSION.jar"
# Soundy's guide: keep only one Soundy jar, or two versions load at once.
for old in "$DIR"/soundy-plugin-*.jar; do
  [ -e "$old" ] && [ "$old" != "$jar" ] && rm -f "$old" && echo "Removed old $(basename "$old")"
done

if [ -f "$jar" ] && echo "$SOUNDY_SHA256  $jar" | sha256sum -c --status; then
  echo "Soundy $SOUNDY_VERSION already installed"
  exit 0
fi

tmp="$DIR/.soundy.download"
rm -f "$jar" "$tmp"
if ! curl -fsSL --retry 3 --max-time 120 -o "$tmp" "$SOUNDY_URL"; then
  rm -f "$tmp"
  echo "WARNING: could not download Soundy $SOUNDY_VERSION; SoundCloud stays off until the next start" >&2
  exit 0
fi
if ! echo "$SOUNDY_SHA256  $tmp" | sha256sum -c --status; then
  rm -f "$tmp"
  echo "WARNING: Soundy download does not match the pinned SHA-256; not installed, SoundCloud stays off" >&2
  exit 0
fi
chmod 0644 "$tmp"
mv "$tmp" "$jar"
echo "Installed Soundy $SOUNDY_VERSION"

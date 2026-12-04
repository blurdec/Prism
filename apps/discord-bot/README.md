# Prism Discord Bot (Rust)

This process connects to the Discord Gateway with Serenity and replies to `@Prism ping` in selected Discord servers. It requests the Guilds and Guild Messages intents. Discord exposes messages that mention the bot without the privileged Message Content intent. Direct messages, bot messages and webhooks are ignored.

## Run on a test server

1. Invite Prism to a test server. Give the bot **View Channel** and **Send Messages** in the text channel used for the test.
2. Set `DISCORD_BOT_TOKEN` in the host's secret environment and set `PRISM_RUST_GUILD_IDS` to the server ID, or comma-separated IDs. Copy IDs from Discord with Developer Mode enabled. Keep development credentials outside Git.
3. From this directory, run `cargo run --locked` with stable Rust. For a continuous process, run `cargo build --release --locked` and supervise `target/release/prism-discord-bot` on a host with outbound HTTPS and Discord Gateway WebSocket access.
4. Wait for `Prism Rust bot connected to Discord.` Type `@Prism ping` using Discord's mention picker. The expected reply is `Prism is online.` Repeat in a server outside the allowlist to confirm it is ignored.

Run `cargo fmt --check`, `cargo clippy --locked --all-targets -- -D warnings` and `cargo test --locked` before changing the worker.

Vercel handles slash commands and components via the signed HTTP endpoint. The Voice Worker and Lavalink handle music. The Rust bot's mention command is separate from the Voice Worker's `!prism ping`. This process supports one Gateway shard.

## Enable member events for test servers

The Rust worker forwards joins and departures to the existing Prism member relay. Dashboard rules for welcome messages and DMs, goodbye messages, automatic roles, member activity, invite tracking, and join and leave logs still apply. Prism also reuses the existing raid checks for joins.

1. Enable **Server Members Intent** in the Discord Developer Portal and set `PRISM_MEMBER_EVENTS_TOKEN` to the same secret of at least 32 characters on the Rust host and Vercel. Set `PRISM_MEMBER_EVENTS_ORIGIN` on the Rust host to the HTTPS origin of that Prism web deployment.
2. Set `PRISM_RUST_MEMBER_GUILD_IDS` to the same comma-separated test server IDs on **both** the Rust host and the Node Member Worker. Deploy both updated workers before sending test events. The Node worker skips Rust-owned joins and departures and continues to process other member features and scheduled work. Keep the setting empty on both workers to leave all member events on Node.
3. Save a welcome and goodbye rule and configure an automatic role in Dashboard. With a non-admin test account, join and leave the test server. Check for one message per enabled rule, and verify the role with both immediate and delayed assignment. Use a role below Prism's highest role and grant Prism **Manage Roles**.

The relay uses the existing limit of 12 membership and delayed-role events per server per minute and caps concurrent requests. Delayed role timers are in memory, so a restart discards pending timers. Rust makes one relay request per event. If a request times out after sending, check the activity log before treating it as lost.

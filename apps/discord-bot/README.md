# Prism Discord Bot (Rust)

This process connects to the Discord Gateway with Serenity and replies to `@Prism ping` in selected Discord servers. It requests the Guilds and Guild Messages intents. Discord exposes messages that mention the bot without the privileged Message Content intent. Direct messages, bot messages and webhooks are ignored.

## Run on a test server

1. Invite Prism to a test server. Give the bot **View Channel** and **Send Messages** in the text channel used for the test.
2. Set `DISCORD_BOT_TOKEN` in the host's secret environment and set `PRISM_RUST_GUILD_IDS` to the server ID, or comma-separated IDs. Copy IDs from Discord with Developer Mode enabled. Keep development credentials outside Git.
3. From this directory, run `cargo run --locked` with stable Rust. For a continuous process, run `cargo build --release --locked` and supervise `target/release/prism-discord-bot` on a host with outbound HTTPS and Discord Gateway WebSocket access.
4. Wait for `Prism Rust bot connected to Discord.` Type `@Prism ping` using Discord's mention picker. The expected reply is `Prism is online.` Repeat in a server outside the allowlist to confirm it is ignored.

Run `cargo fmt --check`, `cargo clippy --locked --all-targets -- -D warnings` and `cargo test --locked` before changing the worker.

Vercel continues to handle slash commands and components via the signed HTTP endpoint. Keep the existing Member Worker for community automation and the existing Voice Worker and Lavalink for music. The Rust bot's mention command is separate from the Voice Worker's `!prism ping`. This slice supports one Gateway shard.

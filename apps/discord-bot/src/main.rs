use serenity::all::{
    Context, CreateAllowedMentions, CreateMessage, EventHandler, GatewayIntents, GuildId, Member,
    Message, Ready, User, UserId,
};
use serenity::{Client, async_trait};
use std::{collections::HashSet, env, process::ExitCode, sync::OnceLock};
use tokio::sync::Semaphore;

mod members;

struct Bot {
    guilds: HashSet<GuildId>,
    bot_id: OnceLock<UserId>,
    replies: Semaphore,
    members: Option<members::Relay>,
}

#[async_trait]
impl EventHandler for Bot {
    async fn ready(&self, _: Context, ready: Ready) {
        let _ = self.bot_id.set(ready.user.id);
        println!("Prism Rust bot connected to Discord.");
    }

    async fn guild_member_addition(&self, ctx: Context, member: Member) {
        if let Some(relay) = &self.members {
            relay
                .forward(
                    &ctx,
                    member.guild_id,
                    &member.user,
                    member.joined_at,
                    members::Kind::Join,
                )
                .await;
        }
    }

    async fn guild_member_removal(
        &self,
        ctx: Context,
        guild_id: GuildId,
        user: User,
        _: Option<Member>,
    ) {
        if let Some(relay) = &self.members {
            relay
                .forward(&ctx, guild_id, &user, None, members::Kind::Leave)
                .await;
        }
    }

    async fn message(&self, ctx: Context, message: Message) {
        let Some(bot_id) = self.bot_id.get() else {
            return;
        };
        if message.author.bot
            || message.webhook_id.is_some()
            || !message.guild_id.is_some_and(|id| self.guilds.contains(&id))
            || !is_ping(&message.content, *bot_id)
        {
            return;
        }
        let Ok(_permit) = self.replies.try_acquire() else {
            return;
        };
        let reply = CreateMessage::new()
            .content("Prism is online.")
            .allowed_mentions(CreateAllowedMentions::new());
        if message
            .channel_id
            .send_message(&ctx.http, reply)
            .await
            .is_err()
        {
            eprintln!("Prism could not send a ping reply. Check channel permissions.");
        }
    }
}

fn is_ping(content: &str, bot_id: UserId) -> bool {
    let mut words = content.split_whitespace();
    let Some(mention) = words
        .next()
        .and_then(|word| word.strip_prefix("<@"))
        .and_then(|word| word.strip_suffix('>'))
    else {
        return false;
    };
    mention.strip_prefix('!').unwrap_or(mention) == bot_id.to_string()
        && words
            .next()
            .is_some_and(|word| word.eq_ignore_ascii_case("ping"))
        && words.next().is_none()
}

fn guild_ids(input: &str) -> Result<HashSet<GuildId>, &'static str> {
    input
        .split(',')
        .map(|part| {
            let id = part.trim();
            id.parse::<u64>()
                .ok()
                .filter(|number| {
                    (17..=20).contains(&id.len())
                        && *number > 0
                        && !id.starts_with('0')
                        && id.bytes().all(|byte| byte.is_ascii_digit())
                })
                .map(GuildId::new)
                .ok_or("Set PRISM_RUST_GUILD_IDS to comma-separated Discord server IDs.")
        })
        .collect()
}

#[tokio::main]
async fn main() -> ExitCode {
    match run().await {
        Ok(()) => ExitCode::SUCCESS,
        Err(message) => {
            eprintln!("{message}");
            ExitCode::FAILURE
        }
    }
}

async fn run() -> Result<(), &'static str> {
    let token = env::var("DISCORD_BOT_TOKEN").unwrap_or_default();
    if token.trim().is_empty() {
        return Err("Set DISCORD_BOT_TOKEN before starting Prism.");
    }
    let guilds = guild_ids(&env::var("PRISM_RUST_GUILD_IDS").unwrap_or_default())?;
    let member_ids = env::var("PRISM_RUST_MEMBER_GUILD_IDS").unwrap_or_default();
    let members = if member_ids.trim().is_empty() {
        None
    } else {
        let member_guilds = guild_ids(&member_ids).map_err(
            |_| "Set PRISM_RUST_MEMBER_GUILD_IDS to comma-separated Discord server IDs.",
        )?;
        Some(members::Relay::new(
            member_guilds,
            &env::var("PRISM_MEMBER_EVENTS_ORIGIN").unwrap_or_default(),
            &env::var("PRISM_MEMBER_EVENTS_TOKEN").unwrap_or_default(),
        )?)
    };
    let mut intents = GatewayIntents::GUILDS | GatewayIntents::GUILD_MESSAGES;
    if members.is_some() {
        intents |= GatewayIntents::GUILD_MEMBERS;
    }
    let bot = Bot {
        guilds,
        members,
        bot_id: OnceLock::new(),
        replies: Semaphore::new(8),
    };
    let mut client = Client::builder(token.trim(), intents)
        .event_handler(bot)
        .await
        .map_err(|_| "Prism could not create a Discord client. Check the bot token and network.")?;

    #[cfg(unix)]
    let mut terminate = tokio::signal::unix::signal(tokio::signal::unix::SignalKind::terminate())
        .map_err(|_| "Prism could not register its shutdown signal.")?;
    let stop = async {
        #[cfg(unix)]
        tokio::select! {
            result = tokio::signal::ctrl_c() => result,
            _ = terminate.recv() => Ok(()),
        }
        #[cfg(not(unix))]
        tokio::signal::ctrl_c().await
    };

    tokio::select! {
        result = client.start() => result.map_err(|_| "Prism could not run the Discord Gateway. Check the bot token and network."),
        result = stop => {
            result.map_err(|_| "Prism could not receive the shutdown signal.")?;
            client.shard_manager.shutdown_all().await;
            Ok(())
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn requires_a_direct_ping_for_this_bot() {
        let id = UserId::new(123456789012345678);
        assert!(is_ping("<@123456789012345678> ping", id));
        assert!(is_ping(" <@!123456789012345678> PING ", id));
        for invalid in [
            "ping",
            "<@123456789012345679> ping",
            "<@&123456789012345678> ping",
            "<@123456789012345678>ping",
            "<@123456789012345678> ping another",
            "prefix <@123456789012345678> ping",
        ] {
            assert!(!is_ping(invalid, id), "{invalid}");
        }
    }

    #[test]
    fn refuses_missing_or_malformed_guild_allowlists() {
        assert_eq!(
            guild_ids("123456789012345678, 456789012345678901")
                .unwrap()
                .len(),
            2
        );
        for invalid in [
            "",
            "123456789012345678,",
            "+123456789012345678",
            "023456789012345678",
            "99999999999999999999",
        ] {
            assert!(guild_ids(invalid).is_err(), "{invalid}");
        }
    }
}

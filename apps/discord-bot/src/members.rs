use reqwest::{Client, StatusCode, Url, header::HeaderValue, redirect::Policy};
use serde::{Deserialize, Serialize};
use serenity::all::{Context, GuildId, Timestamp, User, UserId};
use std::{
    collections::{HashMap, HashSet},
    sync::Mutex,
    time::{Duration, Instant},
};
use tokio::{sync::Semaphore, time};
use uuid::Uuid;

pub struct Relay {
    guilds: HashSet<GuildId>,
    endpoint: Url,
    authorization: HeaderValue,
    http: Client,
    in_flight: Semaphore,
    waiting_roles: Semaphore,
    windows: Mutex<HashMap<GuildId, (Instant, u8)>>,
}

#[derive(Clone, Copy, Serialize, PartialEq)]
#[serde(rename_all = "lowercase")]
pub enum Kind {
    Join,
    Leave,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
struct Envelope<T> {
    guild_id: GuildId,
    changes: T,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
struct MemberEvent<'a> {
    id: String,
    kind: Kind,
    user_id: UserId,
    username: &'a str,
    server: &'a str,
    count: u64,
    bot: bool,
    avatar: &'a str,
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct FollowUp {
    kind: String,
    user_id: UserId,
    delay_seconds: u64,
}

impl FollowUp {
    fn delay_for(&self, user_id: UserId) -> Option<Duration> {
        (self.kind == "autorole" && self.user_id == user_id && self.delay_seconds <= 3_600)
            .then_some(Duration::from_secs(self.delay_seconds))
    }
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct Outcome {
    follow_up: Option<FollowUp>,
}

impl Relay {
    pub fn new(guilds: HashSet<GuildId>, origin: &str, token: &str) -> Result<Self, &'static str> {
        let mut endpoint =
            Url::parse(origin.trim()).map_err(|_| "Set a valid member relay origin.")?;
        if endpoint.scheme() != "https"
            || !endpoint.has_host()
            || !endpoint.username().is_empty()
            || endpoint.password().is_some()
            || endpoint.path() != "/"
            || endpoint.query().is_some()
            || endpoint.fragment().is_some()
        {
            return Err("The member relay origin must be a bare HTTPS origin.");
        }
        endpoint.set_path("/api/webhooks/member-events");
        let token = token.trim();
        if token.len() < 32 {
            return Err("Set PRISM_MEMBER_EVENTS_TOKEN with at least 32 characters.");
        }
        let mut authorization = HeaderValue::from_str(&format!("Bearer {token}"))
            .map_err(|_| "Set a valid PRISM_MEMBER_EVENTS_TOKEN.")?;
        authorization.set_sensitive(true);
        let http = Client::builder()
            .https_only(true)
            .redirect(Policy::none())
            .timeout(Duration::from_secs(32))
            .build()
            .map_err(|_| "Prism could not initialize the member relay client.")?;
        Ok(Self {
            guilds,
            endpoint,
            authorization,
            http,
            in_flight: Semaphore::new(24),
            waiting_roles: Semaphore::new(2_000),
            windows: Mutex::new(HashMap::new()),
        })
    }

    pub async fn forward(
        &self,
        ctx: &Context,
        guild_id: GuildId,
        user: &User,
        joined: Option<Timestamp>,
        kind: Kind,
    ) {
        if !self.guilds.contains(&guild_id) {
            return;
        }
        let Some((name, count)) = ctx
            .cache
            .guild(guild_id)
            .map(|guild| (guild.name.clone(), guild.member_count))
        else {
            eprintln!("Prism skipped a member event while the server snapshot was unavailable.");
            return;
        };
        let id = match (kind, joined) {
            (Kind::Join, Some(joined)) => {
                format!("{}:{}", user.id, joined.unix_timestamp_nanos() / 1_000_000)
            }
            _ => Uuid::new_v4().to_string(),
        };
        let avatar = user
            .static_avatar_url()
            .unwrap_or_else(|| user.default_avatar_url());
        let event = MemberEvent {
            id,
            kind,
            user_id: user.id,
            username: clip_text(user.global_name.as_deref().unwrap_or(&user.name)),
            server: clip_text(&name),
            count,
            bot: user.bot,
            avatar: avatar
                .split_once('?')
                .map_or(avatar.as_str(), |(path, _)| path),
        };

        let Some(outcome) = self.post(guild_id, &event).await else {
            return;
        };
        let (Kind::Join, Some(joined), Some(follow)) = (kind, joined, outcome.follow_up) else {
            return;
        };
        let Some(delay) = follow.delay_for(user.id) else {
            return;
        };
        let Ok(_permit) = self.waiting_roles.try_acquire() else {
            return;
        };
        time::sleep(delay).await;
        // A member who leaves and rejoins must wait for the timer from their new join.
        let Ok(Ok(member)) = time::timeout(
            Duration::from_secs(10),
            ctx.http.get_member(guild_id, user.id),
        )
        .await
        else {
            return;
        };
        if member.joined_at != Some(joined) {
            return;
        }
        let follow_event = serde_json::json!({
            "kind": "autorole", "id": format!("autorole:{}", event.id), "userId": user.id,
        });
        self.post(guild_id, &follow_event).await;
    }

    async fn post<T: Serialize>(&self, guild_id: GuildId, changes: &T) -> Option<Outcome> {
        let _permit = self.in_flight.try_acquire().ok()?;
        if !self.allow(guild_id, Instant::now()) {
            return None;
        }
        let mut response = match self
            .http
            .post(self.endpoint.clone())
            .header("Authorization", self.authorization.clone())
            .json(&Envelope { guild_id, changes })
            .send()
            .await
        {
            Ok(response) => response,
            Err(_) => {
                eprintln!("Prism could not reach the member relay.");
                return None;
            }
        };
        let status = response.status();
        if !status.is_success() {
            eprintln!("Prism member relay returned HTTP {status}.");
        }
        // A failed greeting can still carry an accepted delayed role assignment.
        if !status.is_success() && status != StatusCode::BAD_GATEWAY {
            return None;
        }
        let mut body = Vec::new();
        while let Some(chunk) = response.chunk().await.ok()? {
            if body.len() + chunk.len() > 256 * 1024 {
                return None;
            }
            body.extend_from_slice(&chunk);
        }
        serde_json::from_slice(&body).ok()
    }

    fn allow(&self, guild_id: GuildId, now: Instant) -> bool {
        let Ok(mut windows) = self.windows.lock() else {
            return false;
        };
        let window = windows.entry(guild_id).or_insert((now, 0));
        if now.duration_since(window.0) >= Duration::from_secs(60) {
            *window = (now, 0);
        }
        if window.1 >= 12 {
            return false;
        }
        window.1 += 1;
        true
    }
}

// The existing web relay limits these fields to 100 JavaScript UTF-16 code units.
fn clip_text(text: &str) -> &str {
    let mut length = 0;
    for (index, character) in text.char_indices() {
        length += character.len_utf16();
        if length > 100 {
            return &text[..index];
        }
    }
    text
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn relay_accepts_only_a_bare_https_origin_and_hides_the_secret() {
        let secret = "test-relay-credential-for-local-validation";
        let relay = Relay::new(HashSet::new(), "https://prism.example", secret).unwrap();
        assert_eq!(
            relay.endpoint.as_str(),
            "https://prism.example/api/webhooks/member-events"
        );
        assert!(!format!("{:?}", relay.authorization).contains(secret));
        for invalid in [
            "http://prism.example",
            "https://prism.example/other",
            "https://a@prism.example",
            "https://prism.example/?x=1",
        ] {
            assert!(Relay::new(HashSet::new(), invalid, secret).is_err());
        }
        assert!(Relay::new(HashSet::new(), "https://prism.example", "").is_err());
    }

    #[test]
    fn caps_events_per_guild_and_resets_the_window() {
        let relay = Relay::new(
            HashSet::new(),
            "https://prism.example",
            "a".repeat(32).as_str(),
        )
        .unwrap();
        let first = GuildId::new(1);
        let now = Instant::now();
        for _ in 0..12 {
            assert!(relay.allow(first, now));
        }
        assert!(!relay.allow(first, now));
        assert!(relay.allow(GuildId::new(2), now));
        assert!(relay.allow(first, now + Duration::from_secs(60)));
    }

    #[test]
    fn matches_the_existing_relay_contract() {
        let long_name = "é".repeat(99) + "🦀";
        assert_eq!(clip_text(&long_name), "é".repeat(99));
        let event = MemberEvent {
            kind: Kind::Join,
            id: "123456789012345678:1760000000000".into(),
            user_id: UserId::new(123456789012345678),
            username: "Example",
            server: "Test server",
            count: 42,
            bot: false,
            avatar: "https://cdn.discordapp.com/embed/avatars/0.png",
        };
        let body = serde_json::to_value(Envelope {
            guild_id: GuildId::new(123456789012345679),
            changes: event,
        })
        .unwrap();
        assert_eq!(
            body,
            serde_json::json!({
                "guildId": "123456789012345679", "changes": {
                    "kind": "join", "id": "123456789012345678:1760000000000", "userId": "123456789012345678",
                    "username": "Example", "server": "Test server", "count": 42, "bot": false,
                    "avatar": "https://cdn.discordapp.com/embed/avatars/0.png"
                }
            })
        );
        let result: Outcome = serde_json::from_value(serde_json::json!({
            "logEvents": false, "followUp": {"kind": "autorole", "delaySeconds": 120, "userId": "123456789012345678"}
        })).unwrap();
        let mut follow = result.follow_up.unwrap();
        assert_eq!(
            follow.delay_for(UserId::new(123456789012345678)),
            Some(Duration::from_secs(120))
        );
        assert_eq!(follow.delay_for(UserId::new(123456789012345679)), None);
        follow.delay_seconds = 3_601;
        assert_eq!(follow.delay_for(UserId::new(123456789012345678)), None);
    }
}

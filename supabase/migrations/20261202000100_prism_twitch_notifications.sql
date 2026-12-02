begin;

create schema if not exists prism_notifications;
revoke all on schema prism_notifications from public, anon, authenticated;

create table prism_notifications.twitch_rules (
  guild_id text primary key check (guild_id ~ '^[1-9][0-9]{0,19}$' and (length(guild_id) < 20 or guild_id <= '18446744073709551615')),
  channel_id text not null check (channel_id ~ '^[1-9][0-9]{0,19}$' and (length(channel_id) < 20 or channel_id <= '18446744073709551615')),
  broadcaster_id text not null check (broadcaster_id ~ '^[0-9]{1,30}$'),
  twitch_login text not null check (twitch_login ~ '^[a-z0-9_]{1,25}$'),
  enabled boolean not null,
  template jsonb not null check (jsonb_typeof(template) = 'object'),
  subscription_id text,
  subscription_status text,
  updated_at timestamptz not null default now(),
  check (not enabled or subscription_id is not null)
);

create index twitch_rules_subscription on prism_notifications.twitch_rules (subscription_id, broadcaster_id)
  where enabled;

create table prism_notifications.twitch_deliveries (
  guild_id text not null references prism_notifications.twitch_rules(guild_id) on delete cascade,
  stream_id text not null check (stream_id ~ '^[0-9]{1,30}$'),
  event_id text not null,
  subscription_id text not null,
  broadcaster_id text not null,
  channel_id text not null,
  broadcaster_login text not null,
  broadcaster_name text not null,
  state text not null default 'pending' check (state in ('pending', 'sending', 'sent', 'failed', 'uncertain')),
  attempts int not null default 0 check (attempts >= 0),
  available_at timestamptz not null default now(),
  expires_at timestamptz not null default (now() + interval '30 minutes'),
  updated_at timestamptz not null default now(),
  discord_message_id text,
  primary key (guild_id, stream_id),
  unique (guild_id, event_id)
);

create index twitch_deliveries_pending on prism_notifications.twitch_deliveries (available_at)
  where state = 'pending';

alter table prism_notifications.twitch_rules enable row level security;
alter table prism_notifications.twitch_deliveries enable row level security;
revoke all on all tables in schema prism_notifications from public, anon, authenticated;

commit;

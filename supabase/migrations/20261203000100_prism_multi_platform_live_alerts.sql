begin;

create table prism_notifications.external_rules (
  guild_id text not null check (guild_id ~ '^[1-9][0-9]{0,19}$' and (length(guild_id) < 20 or guild_id <= '18446744073709551615')),
  platform text not null check (platform in ('youtube', 'tiktok')),
  source text not null check (
    (platform = 'youtube' and source ~ '^UC[A-Za-z0-9_-]{22}$')
    or (platform = 'tiktok' and source ~ '^[a-z0-9_][a-z0-9_.]{0,23}$' and source !~ '\\.$')
  ),
  channel_id text not null check (channel_id ~ '^[1-9][0-9]{0,19}$' and (length(channel_id) < 20 or channel_id <= '18446744073709551615')),
  enabled boolean not null,
  template jsonb not null check (jsonb_typeof(template) = 'object'),
  updated_at timestamptz not null default now(),
  primary key (guild_id, platform)
);

create index external_rules_active_source on prism_notifications.external_rules (platform, source) where enabled;

create table prism_notifications.youtube_sources (
  source text primary key check (source ~ '^UC[A-Za-z0-9_-]{22}$'),
  next_check_at timestamptz not null default now()
);

create index youtube_sources_due on prism_notifications.youtube_sources (next_check_at, source);

create table prism_notifications.youtube_daily_budget (
  quota_day date primary key,
  searches integer not null check (searches between 1 and 80)
);

create table prism_notifications.external_deliveries (
  guild_id text not null,
  platform text not null,
  stream_id text not null check (stream_id ~ '^[A-Za-z0-9_-]{1,80}$'),
  source text not null,
  channel_id text not null,
  streamer text not null,
  title text not null,
  state text not null default 'pending' check (state in ('pending', 'sending', 'sent', 'failed', 'uncertain')),
  attempts integer not null default 0 check (attempts >= 0),
  available_at timestamptz not null default now(),
  expires_at timestamptz not null default (now() + interval '30 minutes'),
  updated_at timestamptz not null default now(),
  discord_message_id text,
  primary key (guild_id, platform, stream_id, source),
  foreign key (guild_id, platform) references prism_notifications.external_rules (guild_id, platform) on delete cascade
);

create index external_deliveries_pending on prism_notifications.external_deliveries (available_at)
  where state = 'pending';

alter table prism_notifications.external_rules enable row level security;
alter table prism_notifications.youtube_sources enable row level security;
alter table prism_notifications.youtube_daily_budget enable row level security;
alter table prism_notifications.external_deliveries enable row level security;
revoke all on prism_notifications.external_rules, prism_notifications.youtube_sources,
  prism_notifications.youtube_daily_budget, prism_notifications.external_deliveries from public, anon, authenticated;

commit;

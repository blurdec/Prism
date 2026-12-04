create table if not exists prism_community.discord_counters (
  guild_id text not null references prism.guilds(guild_id) on delete cascade,
  metric text not null check (metric in ('members', 'channels', 'roles')),
  channel_id text not null check (channel_id ~ '^[1-9][0-9]{16,19}$'),
  prefix text not null check (prefix ~ '^[a-z0-9]([a-z0-9-]{0,38}[a-z0-9])?$'),
  enabled boolean not null,
  last_count bigint check (last_count >= 0),
  checked_at timestamptz,
  next_check timestamptz not null default now(),
  lease_until timestamptz,
  issue text,
  primary key (guild_id, metric)
);

create unique index if not exists prism_discord_counters_channel_idx on prism_community.discord_counters (channel_id) where enabled;
create index if not exists prism_discord_counters_due_idx on prism_community.discord_counters (next_check, guild_id, metric) where enabled;
alter table prism_community.discord_counters enable row level security;
revoke all on table prism_community.discord_counters from public, anon, authenticated, service_role;

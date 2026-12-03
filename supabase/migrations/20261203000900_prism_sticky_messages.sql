create table if not exists prism_community.sticky_messages (
  guild_id text not null references prism.guilds(guild_id) on delete cascade,
  channel_id text not null check (channel_id ~ '^[1-9][0-9]{16,19}$'),
  content text check (char_length(content) between 1 and 2000),
  cooldown_seconds integer not null check (cooldown_seconds between 60 and 3600),
  next_at timestamptz not null default now(),
  source_id numeric(20, 0),
  message_id text,
  last_error integer,
  primary key (guild_id, channel_id)
);

alter table prism_community.sticky_messages enable row level security;
revoke all on table prism_community.sticky_messages from public, anon, authenticated, service_role;

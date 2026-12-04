create table if not exists prism_community.auto_reacts (
  guild_id text not null references prism.guilds(guild_id) on delete cascade,
  channel_id text not null check (channel_id ~ '^[1-9][0-9]{16,19}$'),
  reaction_key text not null check (char_length(reaction_key) between 1 and 160),
  reaction_api text not null check (char_length(reaction_api) between 1 and 65),
  next_at timestamptz not null default now(),
  last_message_id numeric(20, 0),
  primary key (guild_id, channel_id)
);

alter table prism_community.auto_reacts enable row level security;
revoke all on table prism_community.auto_reacts from public, anon, authenticated, service_role;

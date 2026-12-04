create schema if not exists prism_community;

create table if not exists prism_community.reaction_roles (
  guild_id text not null references prism.guilds(guild_id) on delete cascade,
  channel_id text not null check (channel_id ~ '^[1-9][0-9]{16,19}$'),
  message_id text not null check (message_id ~ '^[1-9][0-9]{16,19}$'),
  role_id text not null check (role_id ~ '^[1-9][0-9]{16,19}$'),
  reaction_key text not null check (char_length(reaction_key) <= 160 and reaction_key ~ '^(custom:[1-9][0-9]{16,19}|unicode:[a-f0-9]+(-[a-f0-9]+)*)$'),
  enabled boolean not null default false,
  primary key (guild_id, message_id, reaction_key),
  unique (guild_id, role_id)
);

create table if not exists prism_community.reaction_role_grants (
  guild_id text not null,
  message_id text not null,
  reaction_key text not null,
  user_id text not null check (user_id ~ '^[1-9][0-9]{16,19}$'),
  primary key (guild_id, message_id, reaction_key, user_id),
  foreign key (guild_id, message_id, reaction_key)
    references prism_community.reaction_roles (guild_id, message_id, reaction_key) on delete cascade
);

alter table prism_community.reaction_roles enable row level security;
alter table prism_community.reaction_role_grants enable row level security;
revoke all on table prism_community.reaction_roles, prism_community.reaction_role_grants from public, anon, authenticated, service_role;

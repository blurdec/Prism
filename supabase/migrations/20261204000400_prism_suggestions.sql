create table if not exists prism_community.suggestion_panels (
  guild_id text primary key check (guild_id ~ '^[1-9][0-9]{0,19}$'),
  channel_id text not null check (channel_id ~ '^[1-9][0-9]{0,19}$'),
  message_id text not null check (message_id ~ '^[1-9][0-9]{0,19}$')
);

create table if not exists prism_community.suggestions (
  guild_id text not null references prism_community.suggestion_panels(guild_id) on delete cascade,
  interaction_id text not null check (interaction_id ~ '^[1-9][0-9]{0,19}$'),
  member_id text not null check (member_id ~ '^[1-9][0-9]{0,19}$'),
  content text not null check (char_length(content) between 10 and 1000),
  status text not null default 'pending' check (status in ('pending', 'accepted', 'rejected')),
  note text check (char_length(note) <= 300),
  reviewer_id text check (reviewer_id ~ '^[1-9][0-9]{0,19}$'),
  created_at timestamptz not null default now(),
  reviewed_at timestamptz,
  primary key (guild_id, interaction_id)
);

create index if not exists prism_suggestions_by_status on prism_community.suggestions(guild_id, status, created_at desc, interaction_id desc);
create index if not exists prism_suggestions_by_member on prism_community.suggestions(guild_id, member_id, created_at desc, interaction_id desc);
alter table prism_community.suggestion_panels enable row level security;
alter table prism_community.suggestions enable row level security;
revoke all on table prism_community.suggestion_panels, prism_community.suggestions from public, anon, authenticated, service_role;

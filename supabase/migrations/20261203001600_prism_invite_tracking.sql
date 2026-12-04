create table if not exists prism_community.invite_tracking (
  guild_id text primary key check (guild_id ~ '^[1-9][0-9]{0,19}$'),
  enabled boolean not null,
  snapshot jsonb check (jsonb_typeof(snapshot) = 'object'),
  generation bigint not null default 0,
  lease_key text,
  leased_until timestamptz
);

create table if not exists prism_community.invite_joins (
  guild_id text not null references prism_community.invite_tracking(guild_id) on delete cascade,
  event_key text not null check (event_key ~ '^[0-9a-f]{64}$'),
  member_id text not null check (member_id ~ '^[1-9][0-9]{0,19}$'),
  inviter_id text check (inviter_id ~ '^[1-9][0-9]{0,19}$'),
  joined_at timestamptz not null default now(),
  primary key (guild_id, event_key)
);

create index if not exists prism_invite_joins_range_idx
  on prism_community.invite_joins (guild_id, joined_at desc, event_key);
create index if not exists prism_invite_joins_expiry_idx
  on prism_community.invite_joins (joined_at);

alter table prism_community.invite_tracking enable row level security;
alter table prism_community.invite_joins enable row level security;
revoke all on table prism_community.invite_tracking, prism_community.invite_joins from public, anon, authenticated, service_role;

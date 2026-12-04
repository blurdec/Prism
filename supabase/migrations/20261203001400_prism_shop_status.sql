create table if not exists prism_community.shop_status (
  guild_id text primary key references prism.guilds(guild_id) on delete cascade,
  enabled boolean not null,
  rule jsonb not null check (jsonb_typeof(rule) = 'object'),
  checked_at timestamptz,
  next_check timestamptz not null default now(),
  lease_until timestamptz,
  state text check (state in ('open', 'closed')),
  issue text
);

create index if not exists prism_shop_status_due_idx on prism_community.shop_status (next_check, guild_id) where enabled;
alter table prism_community.shop_status enable row level security;
revoke all on table prism_community.shop_status from public, anon, authenticated, service_role;

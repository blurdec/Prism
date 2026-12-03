create schema if not exists prism_greetings;
revoke all on schema prism_greetings from public, anon, authenticated, service_role;

create table if not exists prism_greetings.rules (
  guild_id text not null check (guild_id ~ '^[0-9]{17,20}$'),
  kind text not null check (kind in ('welcome', 'goodbye', 'welcome-dm')),
  settings jsonb not null check (jsonb_typeof(settings) = 'object'),
  primary key (guild_id, kind)
);

alter table prism_greetings.rules enable row level security;
revoke all on table prism_greetings.rules from public, anon, authenticated, service_role;

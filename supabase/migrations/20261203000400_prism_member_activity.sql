begin;

create table prism_greetings.member_activity (
  guild_id text not null check (guild_id ~ '^[1-9][0-9]{16,19}$' and (length(guild_id) < 20 or guild_id <= '18446744073709551615')),
  event_key text not null check (event_key ~ '^[a-f0-9]{64}$'),
  kind text not null check (kind in ('join', 'leave')),
  member_count integer not null check (member_count >= 0),
  received_at timestamptz not null default now(),
  primary key (guild_id, event_key)
);

create index member_activity_guild_time on prism_greetings.member_activity (guild_id, received_at desc);
alter table prism_greetings.member_activity enable row level security;
revoke all on prism_greetings.member_activity from public, anon, authenticated, service_role;

commit;

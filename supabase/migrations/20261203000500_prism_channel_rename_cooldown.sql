begin;

create schema if not exists prism_dashboard;
revoke all on schema prism_dashboard from public, anon, authenticated, service_role;

create table prism_dashboard.channel_rename_cooldowns (
  channel_id text primary key check (channel_id ~ '^[1-9][0-9]{16,19}$' and (length(channel_id) < 20 or channel_id <= '18446744073709551615')),
  next_at timestamptz not null
);

create index channel_rename_cooldowns_due on prism_dashboard.channel_rename_cooldowns (next_at);
alter table prism_dashboard.channel_rename_cooldowns enable row level security;
revoke all on prism_dashboard.channel_rename_cooldowns from public, anon, authenticated, service_role;

commit;

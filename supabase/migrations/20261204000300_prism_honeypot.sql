create table if not exists prism_community.honeypot_settings (
  guild_id text primary key references prism.guilds(guild_id) on delete cascade,
  enabled boolean not null default false,
  watch_channel_id text check (watch_channel_id ~ '^[1-9][0-9]{0,19}$'),
  alert_channel_id text check (alert_channel_id ~ '^[1-9][0-9]{0,19}$'),
  last_message_id numeric(20, 0),
  next_alert_at timestamptz not null default now(),
  lease_until timestamptz,
  last_alert_at timestamptz,
  last_error text,
  constraint prism_honeypot_channels_distinct check (watch_channel_id <> alert_channel_id),
  constraint prism_honeypot_channels_required check (not enabled or (watch_channel_id is not null and alert_channel_id is not null))
);

alter table prism_community.honeypot_settings enable row level security;
revoke all on table prism_community.honeypot_settings from public, anon, authenticated, service_role;

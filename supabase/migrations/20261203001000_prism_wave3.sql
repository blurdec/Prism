-- Wave 3: Shards (economy), Profiles and Facets, Chambers, Starboard, scheduled messages and reminders,
-- and Anti-nuke. Extends the existing prism.wallets and prism.transactions tables for Shards and the existing
-- prism.audit_logs table for Anti-nuke. New tables live in the private prism_community schema.
-- RLS is on everywhere and no API role can read.

-- ---------- Shards: wallets and an append-only transaction history ----------
alter table prism.wallets
  add column if not exists last_daily date,
  add column if not exists last_work_at timestamptz,
  add column if not exists updated_at timestamptz not null default now();

alter table prism.transactions
  add column if not exists idempotency_key text,
  add column if not exists balance_after bigint,
  add column if not exists actor_id text,
  add column if not exists details jsonb not null default '{}'::jsonb;

do $$ begin
  if not exists (select 1 from pg_constraint where conname = 'prism_transactions_key_check') then
    alter table prism.transactions add constraint prism_transactions_key_check
      check (idempotency_key is null or idempotency_key ~ '^[a-z0-9:_-]{8,120}$');
  end if;
  if not exists (select 1 from pg_constraint where conname = 'prism_transactions_details_check') then
    alter table prism.transactions add constraint prism_transactions_details_check check (jsonb_typeof(details) = 'object');
  end if;
  if not exists (select 1 from pg_constraint where conname = 'prism_transactions_balance_check') then
    alter table prism.transactions add constraint prism_transactions_balance_check check (balance_after is null or balance_after >= 0);
  end if;
end $$;

-- The same idempotency key can be used once per server: a retried command or button never pays twice.
create unique index if not exists prism_transactions_idempotency_idx on prism.transactions (guild_id, idempotency_key) where idempotency_key is not null;
create index if not exists prism_transactions_member_idx on prism.transactions (guild_id, user_id, id desc);
create index if not exists prism_wallets_rank_idx on prism.wallets (guild_id, balance desc, user_id);

-- ---------- Profiles and Facets ----------
create table if not exists prism_community.member_profiles (
  guild_id text not null references prism.guilds (guild_id),
  user_id text not null check (user_id ~ '^[0-9]{17,20}$'),
  bio text not null default '' check (char_length(bio) <= 160),
  updated_at timestamptz not null default now(),
  primary key (guild_id, user_id)
);

-- Facets (badges) are defined in prism.guilds.settings_json; this table records who holds each one.
create table if not exists prism_community.member_facets (
  guild_id text not null references prism.guilds (guild_id),
  user_id text not null check (user_id ~ '^[0-9]{17,20}$'),
  facet_id text not null check (facet_id ~ '^[a-z0-9]{8}$'),
  awarded_by text not null check (awarded_by ~ '^[0-9]{17,20}$'),
  awarded_at timestamptz not null default now(),
  primary key (guild_id, user_id, facet_id)
);
create index if not exists prism_member_facets_facet_idx on prism_community.member_facets (guild_id, facet_id);

-- ---------- Chambers (private voice rooms) ----------
-- One chamber per member per server. The row is reserved before the channel is created,
-- so a repeated lobby join cannot create two channels.
create table if not exists prism_community.chambers (
  id bigint generated always as identity primary key,
  guild_id text not null references prism.guilds (guild_id),
  owner_id text not null check (owner_id ~ '^[0-9]{17,20}$'),
  channel_id text unique check (channel_id ~ '^[0-9]{17,20}$'),
  locked boolean not null default false,
  created_at timestamptz not null default now(),
  unique (guild_id, owner_id)
);

-- ---------- Starboard ----------
create table if not exists prism_community.starboard_posts (
  guild_id text not null references prism.guilds (guild_id),
  message_id text not null check (message_id ~ '^[0-9]{17,20}$'),
  channel_id text not null check (channel_id ~ '^[0-9]{17,20}$'),
  star_message_id text check (star_message_id ~ '^[0-9]{17,20}$'),
  stars integer not null default 0 check (stars >= 0),
  updated_at timestamptz not null default now(),
  primary key (guild_id, message_id)
);

-- ---------- Scheduled messages and member reminders ----------
create table if not exists prism_community.scheduled_messages (
  id bigint generated always as identity primary key,
  guild_id text not null references prism.guilds (guild_id),
  request_key text not null check (request_key ~ '^[a-z0-9:-]{8,64}$'),
  kind text not null check (kind in ('message', 'reminder')),
  channel_id text not null check (channel_id ~ '^[0-9]{17,20}$'),
  user_id text check (user_id ~ '^[0-9]{17,20}$'),
  content text not null check (char_length(content) between 1 and 2000),
  repeat_hours integer not null default 0 check (repeat_hours in (0, 24, 168)),
  next_run_at timestamptz not null,
  status text not null default 'scheduled' check (status in ('scheduled', 'sent', 'cancelled', 'failed')),
  attempts integer not null default 0 check (attempts >= 0),
  last_message_id text check (last_message_id ~ '^[0-9]{17,20}$'),
  created_by text not null check (created_by ~ '^[0-9]{17,20}$'),
  created_at timestamptz not null default now(),
  unique (guild_id, request_key),
  check (kind = 'message' or user_id is not null)
);
create index if not exists prism_scheduled_due_idx on prism_community.scheduled_messages (next_run_at) where status = 'scheduled';
create index if not exists prism_scheduled_guild_idx on prism_community.scheduled_messages (guild_id, kind, status, next_run_at);

alter table prism_community.member_profiles enable row level security;
alter table prism_community.member_facets enable row level security;
alter table prism_community.chambers enable row level security;
alter table prism_community.starboard_posts enable row level security;
alter table prism_community.scheduled_messages enable row level security;
alter table prism.wallets enable row level security;
alter table prism.transactions enable row level security;
revoke all on all tables in schema prism_community from public, anon, authenticated, service_role;
revoke all on table prism.wallets, prism.transactions from public, anon, authenticated;

-- ---------- Anti-nuke: reuse prism.audit_logs ----------
-- One row per Discord audit log entry and one trigger per actor per window, even when the worker retries.
create unique index if not exists prism_audit_logs_antinuke_idx
  on prism.audit_logs (guild_id, event_type, (details->>'key'))
  where event_type in ('antinuke.action', 'antinuke.triggered');
create index if not exists prism_audit_logs_antinuke_window_idx
  on prism.audit_logs (guild_id, (details->>'actorId'), created_at)
  where event_type = 'antinuke.action';

-- Wave 2: tickets, transcripts, giveaways and Light (levels).
-- Extends the existing prism.tickets and prism.member_levels tables instead of adding parallel ones.
-- New tables live in a private prism_community schema. RLS is on everywhere and no API role can read.

alter table prism.tickets
  add column if not exists owner_id text check (owner_id ~ '^[0-9]{17,20}$'),
  add column if not exists channel_id text check (channel_id ~ '^[0-9]{17,20}$'),
  add column if not exists claimed_by text check (claimed_by ~ '^[0-9]{17,20}$'),
  add column if not exists closed_by text check (closed_by ~ '^[0-9]{17,20}$'),
  add column if not exists closed_at timestamptz;

do $$ begin
  if not exists (select 1 from pg_constraint where conname = 'prism_tickets_status_check') then
    alter table prism.tickets add constraint prism_tickets_status_check check (status in ('open', 'claimed', 'closed'));
  end if;
end $$;

-- One open ticket per member per server. A double-clicked button cannot open two.
create unique index if not exists prism_tickets_one_open_idx on prism.tickets (guild_id, owner_id) where status <> 'closed';
create unique index if not exists prism_tickets_channel_idx on prism.tickets (channel_id) where channel_id is not null;

alter table prism.member_levels add column if not exists last_message_xp_at timestamptz;
create index if not exists prism_member_levels_rank_idx on prism.member_levels (guild_id, xp desc, user_id);

create schema if not exists prism_community;
revoke all on schema prism_community from public, anon, authenticated, service_role;

-- Private transcript storage. Rows are read only by the server, through a link that expires after 60 seconds.
create table if not exists prism_community.ticket_transcripts (
  ticket_id bigint primary key references prism.tickets (id) on delete cascade,
  guild_id text not null references prism.guilds (guild_id),
  body jsonb not null check (jsonb_typeof(body) = 'object'),
  message_count integer not null check (message_count >= 0),
  created_at timestamptz not null default now(),
  expires_at timestamptz not null
);
create index if not exists prism_ticket_transcripts_expiry_idx on prism_community.ticket_transcripts (expires_at);

create table if not exists prism_community.giveaways (
  id bigint generated always as identity primary key,
  guild_id text not null references prism.guilds (guild_id),
  request_key text not null check (request_key ~ '^[a-z0-9-]{8,40}$'),
  channel_id text not null check (channel_id ~ '^[0-9]{17,20}$'),
  message_id text check (message_id ~ '^[0-9]{17,20}$'),
  prize text not null check (char_length(prize) between 1 and 100),
  winners integer not null check (winners between 1 and 20),
  required_role_id text check (required_role_id ~ '^[0-9]{17,20}$'),
  ends_at timestamptz not null,
  status text not null default 'running' check (status in ('running', 'ended', 'cancelled')),
  winner_ids text[] not null default '{}',
  rounds integer not null default 0 check (rounds >= 0),
  created_by text not null check (created_by ~ '^[0-9]{17,20}$'),
  created_at timestamptz not null default now(),
  unique (guild_id, request_key)
);
create index if not exists prism_giveaways_due_idx on prism_community.giveaways (ends_at) where status = 'running';
create index if not exists prism_giveaways_guild_idx on prism_community.giveaways (guild_id, created_at desc);

-- The primary key is the duplicate-entry guard.
create table if not exists prism_community.giveaway_entries (
  giveaway_id bigint not null references prism_community.giveaways (id) on delete cascade,
  user_id text not null check (user_id ~ '^[0-9]{17,20}$'),
  created_at timestamptz not null default now(),
  primary key (giveaway_id, user_id)
);

alter table prism_community.ticket_transcripts enable row level security;
alter table prism_community.giveaways enable row level security;
alter table prism_community.giveaway_entries enable row level security;
alter table prism.tickets enable row level security;
alter table prism.member_levels enable row level security;
revoke all on all tables in schema prism_community from public, anon, authenticated, service_role;
revoke all on table prism.tickets, prism.member_levels from public, anon, authenticated;

-- Duplicate guard for polls and events posted from the dashboard: one row per request id.
create unique index if not exists prism_audit_logs_community_request_idx
  on prism.audit_logs (guild_id, event_type, (details->>'requestId'))
  where event_type in ('community.poll', 'community.event');

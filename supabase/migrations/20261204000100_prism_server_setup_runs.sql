-- Server setup wizard: one row per confirmed run and one row per planned channel, category or role.
-- Runs are resumable: an item is created at most once and its Discord id and returned name are kept.
begin;

create schema if not exists prism_dashboard;
revoke all on schema prism_dashboard from public, anon, authenticated, service_role;

create table prism_dashboard.server_setup_runs (
  id uuid primary key,
  guild_id text not null check (guild_id ~ '^[1-9][0-9]{16,19}$'),
  actor_id text not null check (actor_id ~ '^[1-9][0-9]{16,19}$'),
  template_id text not null check (length(template_id) between 1 and 40),
  options jsonb not null check (jsonb_typeof(options) = 'object' and pg_column_size(options) < 16384),
  fingerprint text not null check (fingerprint ~ '^[0-9a-f]{8}$'),
  status text not null check (status in ('running', 'stopped', 'completed', 'cancelled')),
  lease_until timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- At most one unfinished run per server, so two tabs cannot create the same layout twice.
create unique index server_setup_runs_active on prism_dashboard.server_setup_runs (guild_id) where status in ('running', 'stopped');
create index server_setup_runs_guild on prism_dashboard.server_setup_runs (guild_id, created_at desc);

create table prism_dashboard.server_setup_items (
  run_id uuid not null references prism_dashboard.server_setup_runs (id) on delete cascade,
  item_key text not null check (item_key ~ '^(cat|ch|role):[a-z0-9-]{1,40}$'),
  position smallint not null check (position between 0 and 200),
  kind text not null check (kind in ('category', 'text', 'voice', 'announcement', 'forum', 'role')),
  parent_key text check (parent_key is null or parent_key ~ '^cat:[a-z0-9-]{1,40}$'),
  planned_name text not null check (char_length(planned_name) between 1 and 100),
  plain_name text not null check (char_length(plain_name) between 1 and 100),
  action text not null check (action in ('create', 'reuse', 'skip')),
  details jsonb not null default '{}'::jsonb check (jsonb_typeof(details) = 'object' and pg_column_size(details) < 2048),
  status text not null check (status in ('pending', 'in_progress', 'done', 'failed', 'skipped')),
  discord_id text check (discord_id is null or discord_id ~ '^[1-9][0-9]{16,19}$'),
  actual_name text check (actual_name is null or char_length(actual_name) between 1 and 100),
  error text check (error is null or char_length(error) <= 200),
  updated_at timestamptz not null default now(),
  primary key (run_id, item_key)
);

create index server_setup_items_order on prism_dashboard.server_setup_items (run_id, position);

alter table prism_dashboard.server_setup_runs enable row level security;
alter table prism_dashboard.server_setup_items enable row level security;
revoke all on prism_dashboard.server_setup_runs from public, anon, authenticated, service_role;
revoke all on prism_dashboard.server_setup_items from public, anon, authenticated, service_role;

commit;

begin;

create schema prism_embeds;
revoke all on schema prism_embeds from public, anon, authenticated, service_role;

create table prism_embeds.drafts (
  guild_id text primary key check (guild_id ~ '^[0-9]{17,20}$'),
  channel_id text not null check (channel_id ~ '^[0-9]{17,20}$'),
  template jsonb not null check (jsonb_typeof(template) = 'object'),
  updated_at timestamptz not null default now()
);

create table prism_embeds.deliveries (
  guild_id text not null check (guild_id ~ '^[0-9]{17,20}$'),
  actor_id text not null check (actor_id ~ '^[0-9]{17,20}$'),
  request_id uuid not null,
  payload_hash text not null check (payload_hash ~ '^[0-9a-f]{64}$'),
  state text not null check (state in ('sending', 'sent', 'failed', 'uncertain', 'rate_limited')),
  message_id text check (message_id ~ '^[0-9]{17,20}$'),
  retry_at timestamptz,
  updated_at timestamptz not null default now(),
  primary key (guild_id, actor_id, request_id),
  check ((state = 'sent') = (message_id is not null)),
  check ((state = 'rate_limited') = (retry_at is not null))
);

alter table prism_embeds.drafts enable row level security;
alter table prism_embeds.deliveries enable row level security;
revoke all on all tables in schema prism_embeds from public, anon, authenticated, service_role;

commit;

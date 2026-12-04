create table if not exists prism_community.faq_panels (
  guild_id text primary key check (guild_id ~ '^[1-9][0-9]{0,19}$'),
  channel_id text not null check (channel_id ~ '^[1-9][0-9]{0,19}$'),
  message_id text not null check (message_id ~ '^[1-9][0-9]{0,19}$'),
  entries jsonb not null check (jsonb_typeof(entries) = 'array' and jsonb_array_length(entries) between 1 and 8),
  published_at timestamptz not null default now()
);

alter table prism_community.faq_panels enable row level security;
revoke all on table prism_community.faq_panels from public, anon, authenticated, service_role;

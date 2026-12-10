-- RSS/Atom feed alerts reuse the YouTube/TikTok alert tables.
alter table prism_notifications.external_rules drop constraint if exists external_rules_platform_check;
alter table prism_notifications.external_rules add constraint external_rules_platform_check
  check (platform in ('youtube', 'tiktok', 'rss'));

alter table prism_notifications.external_rules drop constraint if exists external_rules_check;
alter table prism_notifications.external_rules add constraint external_rules_check check (
  (platform = 'youtube' and source ~ '^UC[A-Za-z0-9_-]{22}$')
  or (platform = 'tiktok' and source ~ '^[a-z0-9_][a-z0-9_.]{0,23}$' and source !~ '\.$')
  or (platform = 'rss' and source ~ '^https://[^[:space:]]+$' and length(source) <= 500)
);

-- Feed items link to their own page instead of a URL built from the source.
alter table prism_notifications.external_deliveries add column if not exists url text
  check (url is null or (length(url) <= 500 and url ~ '^https?://'));

create table if not exists prism_notifications.feed_sources (
  source text primary key check (source ~ '^https://[^[:space:]]+$' and length(source) <= 500),
  next_check_at timestamptz not null default now(),
  -- Newest item already seen, so a feed's back catalogue is not announced when it is first added.
  seen_until timestamptz
);

create index if not exists feed_sources_due on prism_notifications.feed_sources (next_check_at, source);

alter table prism_notifications.feed_sources enable row level security;
revoke all on prism_notifications.feed_sources from public, anon, authenticated;

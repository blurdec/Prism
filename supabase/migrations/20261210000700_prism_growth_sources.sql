-- Where servers come from: the ?ref= of the Prism invite link each server was added with (website, top.gg,
-- a partner, ...), recorded once per server, so the owner can see which channel actually brings servers.
create table if not exists prism.install_sources (
  guild_id text primary key,
  source text not null check (source ~ '^[a-z0-9-]{1,32}$'),
  installed_by text,
  installed_at timestamptz not null default now()
);
create index if not exists install_sources_time_idx on prism.install_sources (installed_at desc);

-- top.gg upvotes (verified by the webhook secret): the latest per user, for the /shards daily vote bonus.
create table if not exists prism_community.bot_votes (
  user_id text primary key,
  voted_at timestamptz not null default now(),
  weekend boolean not null default false
);

alter table prism.install_sources enable row level security;
alter table prism_community.bot_votes enable row level security;
revoke all on prism.install_sources, prism_community.bot_votes from public, anon, authenticated;

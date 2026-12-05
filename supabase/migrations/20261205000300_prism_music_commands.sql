-- Music slash commands and buttons. Discord sends interactions to the website, while the Music Worker holds
-- the voice connection, so the website queues each request here and the worker (which polls every ~1.5 s)
-- runs it and writes the reply text back. Stores no interaction token and no message content beyond the
-- search text the member typed. Rows are deleted by the worker after one day.
create table if not exists prism.music_commands (
  id text primary key check (id ~ '^[1-9][0-9]{16,19}$'),
  guild_id text not null check (guild_id ~ '^[1-9][0-9]{16,19}$'),
  user_id text not null check (user_id ~ '^[1-9][0-9]{16,19}$'),
  command text not null check (command in ('play', 'queue', 'skip', 'pause', 'resume', 'stop', 'shuffle', 'clear', 'remove')),
  query text check (query is null or char_length(query) between 1 and 200),
  position smallint check (position is null or position between 1 and 20),
  locale text not null default 'th' check (locale in ('th', 'en')),
  state text not null default 'pending' check (state in ('pending', 'running', 'done', 'expired')),
  result text check (result is null or char_length(result) <= 2000),
  playing boolean not null default false,
  created_at timestamptz not null default now(),
  finished_at timestamptz
);

create index if not exists music_commands_pending_idx on prism.music_commands (created_at) where state = 'pending';

alter table prism.music_commands enable row level security;
revoke all on table prism.music_commands from public, anon, authenticated, service_role;

-- Dashboard music controls and saved playlists. Requests still go through prism.music_commands, so the
-- Music Worker stays the only process that touches the voice connection. Dashboard rows are marked with
-- origin = 'dashboard'; the worker requires Manage Server for them instead of being in the voice channel.
alter table prism.music_commands
  add column if not exists origin text not null default 'discord';

do $$ begin
  if not exists (select 1 from pg_constraint where conname = 'music_commands_origin_check') then
    alter table prism.music_commands add constraint music_commands_origin_check check (origin in ('discord', 'dashboard'));
  end if;
end $$;

alter table prism.music_commands drop constraint if exists music_commands_command_check;
alter table prism.music_commands add constraint music_commands_command_check
  check (command in ('play', 'queue', 'skip', 'pause', 'resume', 'stop', 'shuffle', 'clear', 'remove', 'previous', 'volume', 'playlist'));

-- Saved playlists: up to 25 search texts or catalog IDs each, played in order through the same queue.
create table if not exists prism.music_playlists (
  id bigint generated always as identity primary key,
  guild_id text not null references prism.guilds (guild_id),
  name text not null check (char_length(name) between 1 and 50),
  tracks jsonb not null check (jsonb_typeof(tracks) = 'array' and jsonb_array_length(tracks) between 1 and 25),
  created_by text not null check (created_by ~ '^[1-9][0-9]{16,19}$'),
  updated_at timestamptz not null default now(),
  unique (guild_id, name)
);

alter table prism.music_playlists enable row level security;
revoke all on table prism.music_playlists from public, anon, authenticated;

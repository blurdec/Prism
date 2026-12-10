-- Spectrum (each member's mix of chat, voice, music, games, cards and focus), server-wide goals and focus rooms.
-- activity_daily keeps one counter per member, Bangkok day and kind: XP-earning messages, voice minutes,
-- music requests and focus minutes. Games and card draws are read from prism.transactions instead.
create table if not exists prism_community.activity_daily (
  guild_id text not null references prism.guilds (guild_id) on delete cascade,
  user_id text not null check (user_id ~ '^[1-9][0-9]{16,19}$'),
  day date not null,
  kind text not null check (kind in ('message', 'voice', 'music', 'focus')),
  amount integer not null default 0 check (amount >= 0),
  primary key (guild_id, user_id, day, kind)
);
create index if not exists prism_activity_daily_day_idx on prism_community.activity_daily (guild_id, day);

-- Optional colour roles: one Discord role per kind, given to members whose 30-day mix leans that way.
create table if not exists prism_community.spectrum_settings (
  guild_id text primary key references prism.guilds (guild_id) on delete cascade,
  enabled boolean not null default false,
  roles jsonb not null default '{}'::jsonb check (jsonb_typeof(roles) = 'object'),
  next_run_at timestamptz not null default now(),
  lease_until timestamptz,
  last_error text check (char_length(last_error) <= 300)
);
-- The kind each member last received a role for, so a daily run only changes members whose colour moved.
create table if not exists prism_community.spectrum_members (
  guild_id text not null references prism.guilds (guild_id) on delete cascade,
  user_id text not null check (user_id ~ '^[1-9][0-9]{16,19}$'),
  kind text not null,
  primary key (guild_id, user_id)
);

-- Server goals: the whole server works towards one number in a period; everyone who helped gets the reward.
create table if not exists prism_community.server_goals (
  id bigint generated always as identity primary key,
  guild_id text not null references prism.guilds (guild_id) on delete cascade,
  title text not null check (char_length(title) between 1 and 80),
  metric text not null check (metric in ('message', 'voice', 'music', 'focus', 'game')),
  target integer not null check (target between 1 and 1000000),
  channel_id text not null check (channel_id ~ '^[1-9][0-9]{16,19}$'),
  message_id text check (message_id ~ '^[1-9][0-9]{16,19}$'),
  reward_shards integer not null default 0 check (reward_shards between 0 and 100000),
  reward_role_id text check (reward_role_id ~ '^[1-9][0-9]{16,19}$'),
  repeat_weekly boolean not null default true,
  period_start timestamptz not null,
  period_end timestamptz not null check (period_end > period_start),
  progress integer not null default 0 check (progress >= 0),
  completed_at timestamptz,
  rewarded_at timestamptz,
  -- Members already given the reward role (roles go out a few per run, Discord limits role changes).
  rewarded_users jsonb not null default '[]'::jsonb check (jsonb_typeof(rewarded_users) = 'array'),
  ended_at timestamptz,
  next_check timestamptz not null default now(),
  lease_until timestamptz,
  last_error text check (char_length(last_error) <= 300),
  created_at timestamptz not null default now()
);
create index if not exists prism_server_goals_due_idx on prism_community.server_goals (next_check) where ended_at is null;

alter table prism_community.activity_daily enable row level security;
alter table prism_community.spectrum_settings enable row level security;
alter table prism_community.spectrum_members enable row level security;
alter table prism_community.server_goals enable row level security;
revoke all on table prism_community.activity_daily, prism_community.spectrum_settings, prism_community.spectrum_members,
  prism_community.server_goals from public, anon, authenticated;

-- /focus start and stop go to the Music Worker through the music queue (it holds the voice connection).
alter table prism.music_commands drop constraint if exists music_commands_command_check;
alter table prism.music_commands add constraint music_commands_command_check
  check (command in ('play', 'queue', 'skip', 'pause', 'resume', 'stop', 'shuffle', 'clear', 'remove', 'previous', 'volume', 'playlist', 'join',
    'loop', 'tts-join', 'tts-leave', 'tts-voice', 'focus-start', 'focus-stop'));

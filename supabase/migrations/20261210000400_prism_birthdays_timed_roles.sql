-- /birthday dates, the yearly greeting log, and /temprole roles that Prism removes when they expire.
create table if not exists prism_community.birthdays (
  guild_id text not null references prism.guilds (guild_id) on delete cascade,
  user_id text not null check (user_id ~ '^[1-9][0-9]{16,19}$'),
  month smallint not null check (month between 1 and 12),
  day smallint not null check (day between 1 and 31),
  updated_at timestamptz not null default now(),
  primary key (guild_id, user_id)
);

create index if not exists birthdays_date on prism_community.birthdays (month, day);

create table if not exists prism_community.birthday_runs (
  guild_id text not null references prism.guilds (guild_id) on delete cascade,
  user_id text not null,
  year smallint not null,
  role_id text,
  role_removed boolean not null default false,
  created_at timestamptz not null default now(),
  primary key (guild_id, user_id, year)
);

create index if not exists birthday_runs_roles on prism_community.birthday_runs (created_at)
  where role_id is not null and not role_removed;

create table if not exists prism_community.timed_roles (
  guild_id text not null references prism.guilds (guild_id) on delete cascade,
  user_id text not null check (user_id ~ '^[1-9][0-9]{16,19}$'),
  role_id text not null check (role_id ~ '^[1-9][0-9]{16,19}$'),
  expires_at timestamptz not null,
  granted_by text,
  attempts integer not null default 0 check (attempts >= 0),
  last_error text,
  created_at timestamptz not null default now(),
  primary key (guild_id, user_id, role_id)
);

create index if not exists timed_roles_due on prism_community.timed_roles (expires_at);

alter table prism_community.birthdays enable row level security;
alter table prism_community.birthday_runs enable row level security;
alter table prism_community.timed_roles enable row level security;
revoke all on prism_community.birthdays, prism_community.birthday_runs, prism_community.timed_roles from public, anon, authenticated;

-- Prism Premium per server: a 30-day free trial once per server (paid plans are not on sale yet).
create table if not exists prism_community.premium (
  guild_id text primary key references prism.guilds (guild_id) on delete cascade,
  status text not null check (status in ('trial', 'active')),
  started_at timestamptz not null default now(),
  expires_at timestamptz not null,
  started_by text,
  updated_at timestamptz not null default now()
);

alter table prism_community.premium enable row level security;
revoke all on prism_community.premium from public, anon, authenticated;

-- Live alerts: 5 accounts per platform, 20 while the server has Premium.
create or replace function prism_notifications.limit_rule_accounts()
returns trigger
language plpgsql
set search_path = pg_catalog
as $$
declare
  allowed integer := case when exists (
    select 1 from prism_community.premium p where p.guild_id = new.guild_id and p.expires_at > now()
  ) then 20 else 5 end;
begin
  if tg_table_name = 'twitch_rules' then
    perform pg_advisory_xact_lock(hashtextextended('prism-alert:twitch:' || new.guild_id, 0));
    if exists (select 1 from prism_notifications.twitch_rules where guild_id = new.guild_id and twitch_login = new.twitch_login) then
      return new;
    end if;
    if (select count(*) from prism_notifications.twitch_rules where guild_id = new.guild_id) < allowed then
      return new;
    end if;
  else
    perform pg_advisory_xact_lock(hashtextextended('prism-alert:' || new.platform || ':' || new.guild_id, 0));
    if exists (select 1 from prism_notifications.external_rules where guild_id = new.guild_id and platform = new.platform and source = new.source) then
      return new;
    end if;
    if (select count(*) from prism_notifications.external_rules where guild_id = new.guild_id and platform = new.platform) < allowed then
      return new;
    end if;
  end if;
  raise exception 'Notification account limit reached' using errcode = 'PZ001';
end;
$$;

revoke all on function prism_notifications.limit_rule_accounts() from public, anon, authenticated;

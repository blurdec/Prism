begin;

-- Keep delivery history when a rule is removed so a replay cannot resend it.
alter table prism_notifications.twitch_deliveries drop constraint twitch_deliveries_guild_id_fkey;
alter table prism_notifications.external_deliveries drop constraint external_deliveries_guild_id_platform_fkey;

alter table prism_notifications.twitch_rules drop constraint twitch_rules_pkey;
alter table prism_notifications.twitch_rules add primary key (guild_id, twitch_login);
alter table prism_notifications.twitch_rules add unique (guild_id, broadcaster_id);
alter table prism_notifications.external_rules drop constraint external_rules_pkey;
alter table prism_notifications.external_rules add primary key (guild_id, platform, source);

create function prism_notifications.limit_rule_accounts()
returns trigger
language plpgsql
set search_path = pg_catalog
as $$
begin
  if tg_table_name = 'twitch_rules' then
    perform pg_advisory_xact_lock(hashtextextended('prism-alert:twitch:' || new.guild_id, 0));
    if exists (select 1 from prism_notifications.twitch_rules where guild_id = new.guild_id and twitch_login = new.twitch_login) then
      return new;
    end if;
    if (select count(*) from prism_notifications.twitch_rules where guild_id = new.guild_id) < 5 then
      return new;
    end if;
  else
    perform pg_advisory_xact_lock(hashtextextended('prism-alert:' || new.platform || ':' || new.guild_id, 0));
    if exists (select 1 from prism_notifications.external_rules where guild_id = new.guild_id and platform = new.platform and source = new.source) then
      return new;
    end if;
    if (select count(*) from prism_notifications.external_rules where guild_id = new.guild_id and platform = new.platform) < 5 then
      return new;
    end if;
  end if;
  raise exception 'Notification account limit reached' using errcode = 'PZ001';
end;
$$;

revoke all on function prism_notifications.limit_rule_accounts() from public, anon, authenticated;

create trigger twitch_rule_account_limit before insert on prism_notifications.twitch_rules
for each row execute function prism_notifications.limit_rule_accounts();
create trigger external_rule_account_limit before insert on prism_notifications.external_rules
for each row execute function prism_notifications.limit_rule_accounts();

commit;

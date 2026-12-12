-- Timed jobs every minute from the database itself.
--
-- GitHub starts the scheduled community-tick Action hours late, so giveaways, reminders, scheduled posts, timed
-- roles and live alerts waited for the Member Worker on the owner's Mac. pg_cron calls the same endpoint every
-- minute with pg_net. The secret is generated here, inside the database, and never appears in a file: the site
-- reads it from this table to check the call, and records when the scheduler last called (dashboard readiness).
--
-- Databases without pg_cron and pg_net (local Postgres, tests) get the table only.

create table if not exists prism_status.scheduler (
  singleton boolean primary key default true check (singleton),
  secret text not null default replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', ''),
  target_url text not null default 'https://prism-bot-community.vercel.app/api/webhooks/community-tick',
  last_called_at timestamptz
);
alter table prism_status.scheduler enable row level security;
revoke all on table prism_status.scheduler from public, anon, authenticated, service_role;
insert into prism_status.scheduler default values on conflict (singleton) do nothing;

do $$
begin
  if (select count(*) from pg_available_extensions where name in ('pg_cron', 'pg_net')) < 2 then
    raise notice 'pg_cron or pg_net is not available: the database scheduler is not installed.';
    return;
  end if;
  create extension if not exists pg_net;
  create extension if not exists pg_cron;
  -- The command reads the secret when it runs, so cron.job and cron.job_run_details never hold it.
  perform cron.schedule('prism-community-tick', '* * * * *', $job$
    select net.http_post(
      url := s.target_url,
      body := '{}'::jsonb,
      headers := jsonb_build_object('Authorization', 'Bearer ' || s.secret, 'Content-Type', 'application/json'),
      timeout_milliseconds := 30000
    ) from prism_status.scheduler s where s.singleton
  $job$);
end
$$;

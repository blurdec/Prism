-- YouTube upload alerts: an opt-in switch on each YouTube live-alert account. Upload alerts use the same delivery
-- queue as live alerts (stream_id "up-<videoId>"), so retries and duplicate protection stay the same.
alter table prism_notifications.external_rules
  add column if not exists uploads boolean not null default false;

do $$ begin
  if not exists (select 1 from pg_constraint where conname = 'external_rules_uploads_youtube_check') then
    alter table prism_notifications.external_rules add constraint external_rules_uploads_youtube_check
      check (uploads = false or platform = 'youtube');
  end if;
end $$;

-- Wave 1 (moderation cases, raid protection, server logs) stores its data in existing tables:
-- settings in prism.guilds.settings_json and records in prism.audit_logs. This migration only adds
-- indexes for case filters and keeps both tables private.
begin;

create index if not exists prism_audit_logs_guild_type_created_idx
  on prism.audit_logs (guild_id, event_type, created_at desc, id desc);

create index if not exists prism_audit_logs_case_target_idx
  on prism.audit_logs (guild_id, (details->>'targetId'), created_at desc, id desc)
  where event_type like 'moderation.%';

alter table prism.audit_logs enable row level security;
alter table prism.guilds enable row level security;
revoke all on table prism.audit_logs, prism.guilds from anon, authenticated;

commit;

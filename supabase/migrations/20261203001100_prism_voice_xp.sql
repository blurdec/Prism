-- Each guild member has one increasing UTC-minute marker. Credit and replay protection
-- are updated atomically together on the existing protected Light table.
alter table prism.member_levels
  add column if not exists last_voice_xp_minute bigint check (last_voice_xp_minute >= 0),
  add column if not exists voice_xp bigint not null default 0 check (voice_xp >= 0);

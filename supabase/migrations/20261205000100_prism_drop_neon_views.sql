-- Drop the legacy neon schema. It held only pass-through views over prism.* (no data of its own) plus the
-- neon.snowflake domain; nothing in this repo or the database depends on it any more (the dashboard reads prism.*).
-- Does not touch public.neon_* tables or any other schema.
drop view if exists
  neon.guilds, neon.wallets, neon.member_levels, neon.transactions, neon.tickets,
  neon.cards, neon.user_cards, neon.social_alerts, neon.audit_logs;
drop domain if exists neon.snowflake;
drop schema if exists neon restrict;

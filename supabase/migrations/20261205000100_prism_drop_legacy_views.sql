-- Dropped a legacy schema of pass-through views over prism.* left from the bot's previous name.
-- Already applied on Production (5 December 2026); a new database never had that schema, so nothing runs here now.
-- The file keeps its version so the migration order stays the same.
select 1;

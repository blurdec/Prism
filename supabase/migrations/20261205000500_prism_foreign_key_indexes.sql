-- Indexes for the two foreign keys the Supabase performance advisor reported as unindexed
-- (lint 0001_unindexed_foreign_keys). Both tables are empty today, so a plain create is instant.
-- No grants change: both tables keep RLS on with no anon/authenticated access.
begin;

create index if not exists prism_user_cards_card_idx on prism.user_cards (card_id);
create index if not exists prism_ticket_transcripts_guild_idx on prism_community.ticket_transcripts (guild_id);

commit;

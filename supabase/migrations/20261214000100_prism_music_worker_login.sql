-- A database login only for the Music Worker, so the computer that runs the workers never holds the website's
-- database password. It can claim and answer /music requests (prism.music_commands), read playlists and server rows,
-- and count music and focus minutes (prism_community.activity_daily). Nothing else.
--
-- The role is created without a password, so it cannot sign in. The owner sets one once from the Supabase SQL editor;
-- apps/voice-worker/music-database-login.sh makes the password, copies the statement and saves the connection string:
--   alter role prism_music_worker with login password '<random>';
--
-- These tables have row-level security and no policy for other roles, so the worker gets policies of its own. Its
-- table privileges are what limit it; the policies only let those privileges see rows.

do $$
begin
  if not exists (select 1 from pg_roles where rolname = 'prism_music_worker') then
    create role prism_music_worker nologin noinherit connection limit 10;
  end if;
end $$;

grant usage on schema prism, prism_community to prism_music_worker;
grant select, update, delete on table prism.music_commands to prism_music_worker;
grant select on table prism.music_playlists, prism.guilds to prism_music_worker;
grant select, insert, update on table prism_community.activity_daily to prism_music_worker;

drop policy if exists prism_music_worker on prism.music_commands;
create policy prism_music_worker on prism.music_commands for all to prism_music_worker using (true) with check (true);
drop policy if exists prism_music_worker on prism.music_playlists;
create policy prism_music_worker on prism.music_playlists for select to prism_music_worker using (true);
drop policy if exists prism_music_worker on prism.guilds;
create policy prism_music_worker on prism.guilds for select to prism_music_worker using (true);
drop policy if exists prism_music_worker on prism_community.activity_daily;
create policy prism_music_worker on prism_community.activity_daily for all to prism_music_worker using (true) with check (true);

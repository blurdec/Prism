-- /join: Prism joins the member's voice channel without a track. Adds 'join' to the allowed music commands.
-- /volume reuses 'volume' (no panel reference) and /leave is sent as 'stop', so they need no change.
alter table prism.music_commands drop constraint if exists music_commands_command_check;
alter table prism.music_commands add constraint music_commands_command_check
  check (command in ('play', 'queue', 'skip', 'pause', 'resume', 'stop', 'shuffle', 'clear', 'remove', 'previous', 'volume', 'playlist', 'join'));

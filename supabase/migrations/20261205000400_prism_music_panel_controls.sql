-- Native panel actions use the existing idempotent queue. Query holds the track
-- and message reference for non-search actions; position holds the target volume.
alter table prism.music_commands
  drop constraint music_commands_command_check,
  drop constraint music_commands_position_check,
  add constraint music_commands_command_check
    check (command in ('play', 'queue', 'skip', 'pause', 'resume', 'stop', 'shuffle', 'clear', 'remove', 'previous', 'volume')),
  add constraint music_commands_position_check check (
    (command = 'volume' and position is not null and position between 0 and 100)
    or (command <> 'volume' and (position is null or position between 1 and 20))
  );

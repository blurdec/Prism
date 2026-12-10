-- Boost thank-you: a fourth greeting kind, posted when a member starts boosting the server.
alter table prism_greetings.rules drop constraint if exists rules_kind_check;
alter table prism_greetings.rules add constraint rules_kind_check check (kind in ('welcome', 'goodbye', 'welcome-dm', 'boost'));

-- Random voice room panel: the Music Worker moves the member who pressed a button.
alter table prism.music_commands drop constraint if exists music_commands_command_check;
alter table prism.music_commands add constraint music_commands_command_check
  check (command in ('play', 'skip', 'pause', 'resume', 'stop', 'shuffle', 'clear', 'remove', 'previous', 'queue', 'volume', 'playlist', 'join',
    'loop', 'tts-join', 'tts-leave', 'tts-voice', 'focus-start', 'focus-stop', 'voice-random'));

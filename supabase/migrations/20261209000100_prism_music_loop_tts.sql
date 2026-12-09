-- Music room loop button and /tts (Prism reads the chat aloud in voice). Both go through the existing queue:
-- 'loop' carries the panel reference in query; 'tts-join' carries "<language>:<text channel id>",
-- 'tts-voice' the language, 'tts-leave' nothing.
alter table prism.music_commands drop constraint if exists music_commands_command_check;
alter table prism.music_commands add constraint music_commands_command_check
  check (command in ('play', 'queue', 'skip', 'pause', 'resume', 'stop', 'shuffle', 'clear', 'remove', 'previous', 'volume', 'playlist', 'join',
    'loop', 'tts-join', 'tts-leave', 'tts-voice'));

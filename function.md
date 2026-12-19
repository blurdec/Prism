# Functions

Everything the bot does when it is complete. Each item is a function the bot performs. Commands are in `code`. Every function can be switched on, configured and previewed from the web dashboard (section 19), every message the bot sends can be customized, and everything works in Thai and English. Rules that apply to every function are in section 21.

---

## 1. Core

1.1 `/help` lists every command available in the server, with a short description and a link to its guide. It groups commands by category once there are many.
1.2 `/setup` creates the channels a feature needs (for example a music room) with the right permissions, in one step.
1.3 `/status` shows whether the bot, its voice service and its database are online, with response times.
1.4 `/dashboard` and `/invite` give links to the server's dashboard and to add the bot.
1.5 `/serverinfo`, `/userinfo`, `/avatar`, `/roles` and `/channels` show information about the server, a member, their avatar, roles and channels.
1.6 `/remind set | list | cancel` sets, lists and cancels personal reminders, in the member's own time zone.
1.7 `/poll` creates a poll with up to 10 options and a closing time, and shows live results.
1.8 `/choose` and `/roll` pick a random option or roll dice.
1.9 Commands appear only when their feature is on. Commands that change settings are limited to members with the right permission.
1.10 The bot's name, avatar, banner and status text can be customized per server.

## 2. Music

### Sources and links

2.1 `/play` accepts a song name or a link, and plays it in the member's voice channel.
2.2 YouTube: video, Shorts, live stream, playlist and mix links, plus YouTube Music links.
2.3 Spotify: track, album, playlist and artist (top tracks) links. The bot finds the same song on a playable source.
2.4 Apple Music: song, album and playlist links, found on a playable source the same way.
2.5 SoundCloud: track and set (playlist) links.
2.6 Playlists and albums are added to the queue in order, up to a maximum size. Private or deleted playlists, and songs that cannot be played, are skipped with a note saying how many were left out.
2.7 Long links are shortened in messages.

### Search

2.8 `/play` suggests matching songs while the member types (autocomplete).
2.9 A plain search shows the top 5 results with title, artist and length, and the member picks one. In the music room, typing a name plays the first result.
2.10 The member can choose where to search: YouTube, YouTube Music or SoundCloud, with a server default.

### Playback and queue

2.11 `/queue`, `/skip`, `/pause`, `/resume`, `/stop`, `/loop` (song or queue), `/shuffle`, `/remove`, `/move`, `/volume` and `/nowplaying` control playback.
2.12 Play next (jump the queue), previous, replay, `/seek` to a time, and clear the queue.
2.13 A limit on how many songs each member can have in the queue, and an option to block duplicate songs.
2.14 If a song fails to load, the bot tries the same song from another source before skipping it.
2.15 Autoplay: when the queue ends, the bot keeps playing similar songs.
2.16 24/7 mode: the bot stays in the voice channel when the queue is empty.
2.17 The bot leaves after a set idle time, unless 24/7 mode is on.
2.18 `/lyrics` shows the lyrics of the current song.
2.19 Audio effects: nightcore, bass boost, 8D, speed and pitch.

### Playlists and history

2.20 Saved playlists: members save the queue or a song to their own playlists, play them later and share them.
2.21 History: a list of recently played songs in the server, with a button to play one again.

### Music room and cards

2.22 Music room: a dedicated channel where typing a song name plays it. The member's message is removed, and the room keeps one panel message.
2.23 The panel shows the bot's banner while idle. While a song plays it becomes "Now playing", with the cover art, title, artist, length, who requested it, the voice channel and the next 5 songs.
2.24 Panel buttons: play/pause, skip, stop, loop, shuffle, request a song (form), and open the queue.
2.25 A "Now playing" card is posted for each new song, with the same information.
2.26 The voice channel's status shows the song that is playing.

### Rules

2.27 The member must be in the same voice channel as the bot to control it.
2.28 DJ role: only members with the role can skip, stop or change other people's songs. Everyone else can vote to skip.
2.29 Age-restricted and region-blocked songs are skipped with a clear reason.
2.30 The bot plays in many servers at the same time, each with its own queue and settings.

## 3. Text to speech

3.1 `/tts join` brings the bot into the member's voice channel and reads the chat of a chosen text channel aloud.
3.2 `/tts leave` stops reading and leaves the channel.
3.3 `/tts voice` chooses the language, voice and speed. Supported languages and voices are listed, with Thai and English at least.
3.4 Mixed Thai and English in one message is read with the right voice for each part.
3.5 A pronunciation dictionary lets admins set how names, slang and abbreviations are read.
3.6 The bot reads the speaker's name before each message, and skips links, emoji codes and code blocks.
3.7 A maximum message length (longer messages are cut short) and a rate limit per member.
3.8 Members can opt out of being read. Admins choose which channels and roles are read.
3.9 Music and TTS share the voice connection without cutting each other off.

## 4. Moderation

4.1 `/warn`, `/warns`, `/timeout`, `/untimeout`, `/kick`, `/ban` and `/unban` act on members. Every action takes a reason.
4.2 Temporary bans that lift on their own after a set time.
4.3 Mass ban: ban a list of users at once.
4.4 `/ban` also works on users who have already left the server.
4.5 `/purge` deletes recent messages, filtered by member, bots, links or attachments.
4.6 `/slowmode`, `/lock` and `/unlock` control a channel.
4.7 Nickname moderation: reset or fix nicknames that are offensive, unreadable or impersonate staff.
4.8 DM templates for each action, telling the member what happened, why, and how to appeal.
4.9 Appeals: banned or punished members send an appeal through a form, and staff accept or reject it.
4.10 Cases: every action is recorded as a numbered case. `/case list` and `/case view` show history per member, and cases can be edited or closed.
4.11 Automatic punishments after a number of warnings (for example 3 warnings = 1-hour timeout).
4.12 Immune roles that moderation and automatic rules never touch.
4.13 Members cannot act on someone with an equal or higher role.

## 5. Protection

5.1 Anti-spam: limits on message rate, repeated text, mentions, emoji, caps and new-line floods, with a chosen punishment.
5.2 Scam link protection: blocks fake Nitro, Steam and phishing links and known scam domains.
5.3 Invite link blocking: removes invites to other servers, with allowed servers and roles.
5.4 NSFW image filter for channels that are not age-restricted.
5.5 Discord AutoMod rules managed from the dashboard (keyword lists, mention spam, spam content).
5.6 New account filter: accounts younger than a set age are kicked, held in a waiting role or flagged.
5.7 Alt account detection: flags new members who look like a second account of someone banned.
5.8 Raid protection: detects a burst of joins and responds by locking channels, raising the verification level or timing out new members.
5.9 Anti-nuke: detects mass deletion of channels or roles, mass bans, or webhook abuse by staff, removes the person's roles and alerts the owner.
5.10 Honeypot channel: anyone who posts in a hidden trap channel is treated as a bot and removed.
5.11 Verification: new members must pass a check before they get access. The admin chooses the check: a button, a question, or an image captcha. A "why verify" button explains it, and a success message confirms it.

## 6. Logs

6.1 Server logs to chosen channels for: messages edited or deleted, members joining and leaving, nickname and role changes, bans and timeouts, channels created, changed or deleted, roles changed, invites, and voice join, leave and move.
6.2 Each kind of event can go to its own channel or be turned off.
6.3 Channels and roles to ignore.
6.4 Attachments of deleted messages are saved and shown in the log.
6.5 Logs are kept for a set time, then removed.
6.6 Moderation actions are logged with the moderator, the reason and the case number.
6.7 An activity log in the dashboard records every settings change and who made it.

## 7. Welcome and members

7.1 Welcome message in a channel: text, embed or image card with the member's name, avatar and member number.
7.2 Messages can use variables, such as `{user}`, `{user.name}`, `{server}`, `{count}`, `{inviter}` and `{date}`, with the full list shown next to the editor.
7.3 Admins upload their own background image for welcome cards, or pick a built-in design.
7.4 A "send test" button posts a sample to check the message before it goes live.
7.5 Goodbye message when a member leaves.
7.6 Welcome DM sent privately to the new member.
7.7 Boost thank-you message with a customizable embed.
7.8 Join roles given automatically to new members (separately for humans and bots), optionally after a delay.
7.9 Member counters: channel names that show the member count, online count, boosts or other server stats and update automatically.
7.10 Birthdays: `/birthday set | remove | list`. The bot posts a birthday greeting and gives a birthday role for the day.
7.11 Invite tracking: records which invite each member used and who invited them. `/invites` and `/invite leaderboard` show the results.

## 8. Roles

8.1 Button roles: a message with buttons that give or remove roles.
8.2 Reaction roles: the same with emoji reactions.
8.3 Dropdown roles: pick roles from a menu.
8.4 Role panels can be limited to one role per group, or require another role first.
8.5 `/temprole add | list | remove` gives a role that expires on its own after a set time.
8.6 Role menus and panels are decorated with images, colors and text.

## 9. Tickets

9.1 Ticket panels with buttons or a menu. Each option opens a private ticket channel or thread for a topic.
9.2 A form asks questions before the ticket opens, with text fields and dropdowns.
9.3 Tickets are numbered in order (#0001) and have a priority (low, normal, high, urgent) that staff can change.
9.4 Staff roles per topic, claim button, add or remove members, rename, and close with a reason.
9.5 Staff are reminded when a ticket waits longer than a set time without an answer.
9.6 After a ticket closes, the member rates the help (1–5 stars, with an optional comment).
9.7 Transcripts are saved when a ticket closes and sent to a log channel and to the member.
9.8 Limits per member, automatic close after inactivity, and reopen.
9.9 Ticket history: search closed tickets by member, topic or date.
9.10 Ticket insights: number of tickets, response times, ratings and staff activity over time.
9.11 Panels are fully decorated: title, text, color, image and button labels.

## 10. Shop and sales

10.1 Products have a name, image, description, price and stock count. Stock goes down with each sale, and sold-out products are marked.
10.2 Sale announcements posted with a custom sender name and avatar (webhook style), with product images.
10.3 Product menu: members pick a product from a menu, and the bot opens an order ticket with the product details.
10.4 Orders move through statuses: waiting for payment → paid → delivered (or cancelled). The buyer is told at each step.
10.5 Payment command shows a payment QR code and the amount.
10.6 A receipt is sent to the buyer by DM when the order is paid.
10.7 Shop status: the bot shows whether the shop is open or closed and updates it on a schedule.
10.8 Partner counter: a thank-you message for each partnership, with weekly and total counts per staff member.

## 11. Levels

11.1 Members earn XP for chatting and for time in voice channels, with a cooldown and channels or roles that earn nothing.
11.2 XP formula: a set amount of XP per message and per voice minute, with each level needing more XP than the one before. Admins can change the amounts and the curve.
11.3 `/rank` shows an image card with the avatar, level, XP bar and rank.
11.4 `/leaderboard` shows the top members, also on a public web page.
11.5 Level-up message as an image card, in the channel or by DM. Text, image and colors are customizable, with built-in designs to choose from.
11.6 Role rewards at chosen levels, kept or replaced as members level up.
11.7 XP multipliers for roles, channels and events.
11.8 Reset the levels of one member or of the whole server, with a confirmation.
11.9 Import levels from other level bots, so members keep their progress.

## 12. Economy and games

12.1 A server currency with its own name and emoji. `/balance`, `/daily` and `/work` earn it, with a bonus for daily streaks.
12.2 `/pay` transfers currency between members.
12.3 Admins give or take currency from a member, with a reason that is logged.
12.4 Limits that stop abuse: cooldowns, daily earning caps, a minimum account age to transfer, and bet limits.
12.5 Games played with the currency: blackjack, slots, coin flip and others.
12.6 A shop where members spend the currency on roles, temporary roles and items.
12.7 `/history` shows a member's transactions.
12.8 Collectible cards: members collect cards of different rarities. `/cards inventory` shows their collection, and cards can be traded.
12.9 Server-moment cards: popular messages become special collectible cards that exist only in that server.

## 13. Community

13.1 `/profile view | bio` shows a member profile with level, currency, cards, badges and a short bio.
13.2 Spectrum: each member's mix of activity (chat, voice, music, games, cards) becomes their own color, shown as a spectrum bar, and can give a matching color role.
13.3 Server goals: admins set weekly goals (for example 100 voice hours together). A progress bar updates in a channel, and everyone gets a reward when the goal is reached.
13.4 Starboard: messages with enough reactions are reposted to a highlight channel.
13.5 Suggestions: members submit ideas, others vote, and staff approve or reject them with a reason.
13.6 Giveaways: prize, duration, number of winners, required roles or levels, entry button, reroll and end early.
13.7 Giveaway bonus entries: chosen roles get extra entries.
13.8 Giveaway winners are told by DM and must claim the prize within a set time, or a new winner is drawn.
13.9 Events: scheduled server events with reminders and RSVP.
13.10 Confessions: anonymous messages posted by the bot, with a private record for staff.
13.11 AFK: `/afk` sets a reason, and the bot replies when someone mentions the member.
13.12 Server wrap-up: a yearly or monthly summary card for each member and for the whole server (top songs, voice hours, levels gained, rarest card).
13.13 Daily server report: each morning a summary of yesterday's activity, written like a weather forecast.
13.14 Time capsule: members write messages that the bot opens on a chosen date, such as the server's anniversary.
13.15 AI community summary: a weekly read-out of the server's activity, built from totals only, with no names or messages.

## 14. Voice rooms

14.1 Temporary voice rooms: joining a hub channel creates a private room for the member, deleted when it empties.
14.2 `/voice name | limit | lock | unlock | hide | show | claim | transfer` and a control panel with buttons manage the room.
14.3 Owners can kick members, allow or block specific people, and keep settings for their next room.
14.4 Random voice room: a button sends members into a random room to meet others.
14.5 Focus room: a voice room with Pomodoro timing (for example 25 minutes focus, 5 minutes break). The bot announces each phase by voice. `/focus start | stop | stats` controls it and tracks focus hours with a leaderboard.
14.6 Voice word game: the bot speaks a clue in a voice channel, and the first member to type the answer wins currency.

## 15. Messages and automation

15.1 Announcements: compose and send embed messages with a live preview, to any channel, now or on a schedule.
15.2 Scheduled messages that repeat daily, weekly or monthly.
15.3 Custom commands: admins create their own slash commands with text, embed or role actions.
15.4 Auto-responders: reply automatically when a message contains chosen words.
15.5 Auto-reactions: react automatically to messages in chosen channels.
15.6 Auto-delete: remove messages in chosen channels after a set time.
15.7 Sticky messages: a message that stays at the bottom of a channel.
15.8 Forms: members fill a form, and answers go to a staff channel with approve and reject buttons.
15.9 FAQ: a set of answers the bot posts on request.

## 16. Notifications

16.1 Live alerts when a creator goes live or posts a new video on Twitch, YouTube, TikTok and Kick.
16.2 Live streams, regular videos and Shorts can be turned on or off separately, each with its own message.
16.3 Accounts are checked at a set interval (for example every 2 minutes for live streams), and each post is announced once.
16.4 RSS and news feeds posted to a channel.
16.5 Each alert has its own channel, role ping and message template.
16.6 A test button sends a sample alert, and the dashboard shows the latest delivery result per account.

## 17. Growth

17.1 Bot listing votes (for example top.gg) with a thank-you and a reward for voters.
17.2 Clubs: member-run groups inside the server with their own roles and channels.
17.3 Invite rewards: roles or currency for inviting members who stay.

## 18. Premium

18.1 A free plan that covers every core function. Free limits never shrink.
18.2 A paid plan per server with higher limits (more alert accounts, goals and temporary roles), 24/7 music, special card themes, one year of statistics, and a badge.
18.3 A free trial, then monthly or yearly payment.
18.4 Payment by QR code with slip review, and a page showing the plan, expiry date and payment history.

## 19. Web dashboard

19.1 Sign in with Discord. Shows the servers the member manages, separated into servers that already have the bot and servers that need an invite.
19.2 Overview of a server: setup progress for every turned-on feature, member and online counts, open tickets, boosts, and a to-do list (waiting tickets, giveaways ending, unfinished setup).
19.3 One page per feature: settings beside a live preview of the Discord message, with search across all settings.
19.4 Readiness report: for every feature, what is missing (bot permissions, channels, roles, keys, voice service) and a link to fix it.
19.5 Staff and managers: give dashboard access to other members, with limits on which pages they can change.
19.6 Backup and restore: save all of a server's settings and bring them back later.
19.7 Import and export: download settings as a file and load them into another server.
19.8 Undo: reverse the last change on a page.
19.9 Analytics: messages, voice time, joins and leaves, music, tickets and currency over time.
19.10 Activity log of every change made from the dashboard.
19.11 Works on phone and desktop, in Thai and English.

## 20. Public website

20.1 Home page that explains the bot and links to invite it.
20.2 Feature pages, a command directory with search and examples, and setup guides for every feature.
20.3 Public leaderboards and profiles for servers that allow it.
20.4 Status page with current status and history.
20.5 Plans and pricing, changelog for major updates, FAQ, privacy policy and terms.

## 21. Rules for every function

21.1 Permissions: admins choose which roles and channels can use each command.
21.2 Cooldowns on every command, with admins able to change them.
21.3 Error messages say what went wrong and how to fix it (for example a missing permission or a full queue), never a bare "failed".
21.4 Language: the server sets a default language, and each member can choose their own.
21.5 Time zone: each server sets its own time zone, used for schedules, reminders, daily resets and reports.
21.6 Privacy: members can see and delete the data the bot keeps about them.
21.7 The bot asks only for the Discord permissions its turned-on functions need, and the dashboard shows why each one is needed.
21.8 Limits are clear: when a limit is reached, the member is told which limit and what it is.

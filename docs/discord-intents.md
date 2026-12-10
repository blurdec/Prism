# Prism: privileged intent answers

Discord reviews Message Content and Server Members once an app reaches 10,000 users, and again every year after that. The bot keeps working while the review runs. When the Developer Portal asks (Bot → Privileged Gateway Intents → the review form), paste the answers below. They match what the code does today and the Privacy Policy at `/privacy`. Update this file whenever a feature starts or stops using an intent.

Dashboard → Readiness warns from 8,000 members across all servers, so there's time to prepare.

Prism does **not** request the Presence intent.

## Message Content

**Why Prism needs it (paste this):**

> Prism reads message text only in servers that turned the matching feature on in the Prism dashboard, and only for that feature:
> 1. TTS (/tts join): reads new messages in the chosen text channel aloud in the voice channel. Text is sent to the speech service and is not stored.
> 2. Music request channel: a member types a song name in the channel created by /setup; Prism searches it and deletes the message. Not stored.
> 3. Autoresponders: matches the server's own trigger words and replies. Only the match result is used; the message is not stored.
> 4. Starboard: copies a message that reached the server's reaction threshold into the starboard channel the admins chose.
> 5. Server logs (optional): when admins turn on message logs, the text of edited and deleted messages is posted to their private log channel in their own server. The worker passes it to Prism's website only to post that log; it is not saved in Prism's database.
> 6. Text commands (!prism) as a fallback for servers that prefer them.
> Levels from chat use only that a message was sent (a timestamp and the author ID), never the text.
> Slash commands and buttons cannot do these: they react to ordinary messages that members already write.
> Prism never sells, shares or uses message content to train AI models.

**Where in the code:** `apps/voice-worker/src/index.ts` (music room, TTS), `apps/voice-worker/src/member-events.ts` (autoresponders, starboard, logs), `apps/web/lib/dashboard/readiness.ts` (which modules require it).

## Server Members

**Why Prism needs it (paste this):**

> Prism uses member join, leave and update events only for features a server turned on:
> 1. Welcome, goodbye and boost thank-you messages.
> 2. Auto roles for new members and verification roles.
> 3. Raid protection: scores joins (account age, join rate) to stop raids.
> 4. Member counters and server goal progress.
> 5. Birthdays and timed roles: checks the member is still in the server before giving or removing a role.
> Prism stores only member IDs with the data a feature needs (XP, roles to remove, birthday date). Server owners can ask for their server's data to be deleted through the contact on /privacy.

## Data retention to state if asked

- Ticket transcripts: private storage, readable only by the ticket opener and staff.
- XP, Shards, cards, birthdays, timed roles: kept until the server owner asks for deletion. (Prism does not yet delete them automatically when removed from a server.)
- Message text: not stored (see above), except where a server's own starboard or log channel posts it inside that server.
- Requests to see or delete data: the contact on `/privacy`.

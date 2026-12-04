export const featureStates = {
  available: { label: 'Open in Prism', style: 'border-cyan-300/20 bg-cyan-300/8 text-cyan-100' },
  setup: { label: 'Requires setup', style: 'border-amber-300/20 bg-amber-300/8 text-amber-100' },
  planned: { label: 'Planned', style: 'border-white/15 bg-white/5 text-zinc-200' },
} as const

type FeatureState = keyof typeof featureStates
type Feature = {
  title: string
  description: string
} & (
  | { state: 'planned'; view?: never; href?: never }
  | { state: Exclude<FeatureState, 'planned'>; view: string; href?: never }
  | { state: Exclude<FeatureState, 'planned'>; href: `/${string}`; view?: never }
)

export const dashboardFeatureGroups: readonly { title: string; features: readonly Feature[] }[] = [
  { title: 'Server & permissions', features: [
    { title: 'Quick Setup', description: 'Check the selected server, channel access, and the integrations that need configuration.', state: 'available', view: 'overview' },
    { title: 'Analytics & insights', description: 'Review the Discord snapshot and observed member joins and departures when the relay is connected.', state: 'setup', view: 'analytics' },
    { title: 'Channel access', description: 'Find text channels where your account and Prism can send embeds.', state: 'setup', view: 'setup' },
    { title: 'Channel directory', description: 'Review visible Discord channels and manage names, categories, slowmode, and posting locks with the required permissions.', state: 'setup', view: 'channels' },
    { title: 'Role directory', description: 'Inspect roles and manage names, colors, selected permissions, ordering, and assignments when permitted.', state: 'setup', view: 'roles' },
    { title: 'Activity log', description: 'Review recent Prism events when server activity is available.', state: 'setup', view: 'activity' },
    { title: 'Audit filters', description: 'Find configuration changes by date, module, and administrator.', state: 'planned' },
    { title: 'Staff & managers', description: 'Give a Discord role access to chosen dashboard modules without Manage Server. Each action still checks the member’s own Discord permissions.', state: 'setup', view: 'staff' },
    { title: 'Settings export', description: 'Export Prism settings for a backup, with credentials and private content excluded.', state: 'planned' },
  ] },
  { title: 'Moderation & safety', features: [
    { title: 'Spam protection', description: 'Configure Discord AutoMod rules for spam and excessive mentions.', state: 'setup', view: 'anti-spam' },
    { title: 'Member moderation', description: 'Kick, ban, or time out a Discord member with role hierarchy and permission checks.', state: 'setup', view: 'member-actions' },
    { title: 'Moderation cases', description: 'Record warnings with a reason, and keep timeouts, kicks, and bans from Member actions with moderator and time. Filter by member, moderator, or type.', state: 'setup', view: 'cases' },
    { title: 'Protected roles', description: 'Exempt staff roles from dashboard moderation, raid protection, and Prism AutoMod rules.', state: 'setup', view: 'immunity' },
    { title: 'Server logs', description: 'Post message edits and deletions, joins and leaves, role changes, and channel changes to a log channel. Requires the Member Worker.', state: 'setup', view: 'server-logs' },
    { title: 'Moderation alerts', description: 'Route configured rule alerts to a staff channel.', state: 'planned' },
    { title: 'Anti-nuke', description: 'Alert your team when one account makes many destructive changes quickly, and optionally remove its dangerous roles. Requires the Member Worker.', state: 'setup', view: 'anti-nuke' },
    { title: 'Raid protection', description: 'Score joins by account age, avatar, and join bursts, act on high-risk joins, and pause invites in an emergency. Requires the Member Worker.', state: 'setup', view: 'raid' },
    { title: 'Command permissions', description: 'Limit Prism commands by Discord roles or channels from one place.', state: 'planned' },
  ] },
  { title: 'Members & roles', features: [
    { title: 'Welcome messages', description: 'Write a message or embed for new members. Delivery uses the Member Worker.', state: 'setup', view: 'welcome' },
    { title: 'Goodbye messages', description: 'Configure a separate message for members who leave.', state: 'setup', view: 'goodbye' },
    { title: 'Welcome DMs', description: 'Preview a welcome DM and configure its member-event delivery.', state: 'setup', view: 'welcome-dm' },
    { title: 'Member card images', description: 'Attach a generated card with the member avatar, name and member number to welcome or goodbye embeds. Delivery uses the Member Worker.', state: 'setup', view: 'welcome' },
    { title: 'Invite tracking', description: 'Record joins and attribute them to invite creators when attribution is possible. Requires the Member Worker.', state: 'setup', view: 'invite-tracking' },
    { title: 'Invite insights', description: 'Review active Discord invite links and usage totals by inviter.', state: 'setup', view: 'invite-insights' },
    { title: 'Verification', description: 'Let members accept the server rules to receive a role.', state: 'setup', view: 'verification' },
    { title: 'Button roles', description: 'Publish a panel so members can opt into roles you approve.', state: 'setup', view: 'button-roles' },
    { title: 'Refract · Auto roles', description: 'Give up to five roles when a member joins, immediately or after a delay, with role position checks. Requires the Member Worker.', state: 'setup', view: 'join-roles' },
    { title: 'Role menus', description: 'Offer a compact Discord dropdown for selecting one or more community roles.', state: 'planned' },
    { title: 'Member join & leave trends', description: 'Show aggregate activity without exposing private member details.', state: 'planned' },
  ] },
  { title: 'Live & announcements', features: [
    { title: 'Twitch alerts', description: 'Track up to five accounts and customize each message and destination. Requires EventSub.', state: 'setup', view: 'notifications' },
    { title: 'YouTube LIVE alerts', description: 'Track up to five channels using a Data API key and scheduled checks.', state: 'setup', view: 'notifications' },
    { title: 'TikTok LIVE alerts', description: 'Track up to five accounts when an authorized LIVE connector is attached.', state: 'setup', view: 'notifications' },
    { title: 'Announcement embeds', description: 'Compose, preview, and post an embed to an eligible Discord channel.', state: 'setup', view: 'embeds' },
    { title: 'Alert delivery history', description: 'Show the last successful post or an actionable error for each tracked account.', state: 'planned' },
    { title: 'Test a live alert', description: 'Send a clearly labeled test message to a selected channel without a live event.', state: 'planned' },
    { title: 'Shop status', description: 'Rename a channel on a weekly schedule with the shared 10-minute cooldown. Requires the Member Worker.', state: 'setup', view: 'shop-status' },
    { title: 'Reaction roles', description: 'Let members add or remove a role by reacting to a message. Requires the Member Worker.', state: 'setup', view: 'reaction-roles' },
    { title: 'Scheduled messages & reminders', description: 'Post a message once, daily or weekly, and let members set reminders with /remind. Requires the Member Worker tick.', state: 'setup', view: 'scheduled' },
    { title: 'YouTube uploads', description: 'Opt into notifications for new uploads separately from LIVE streams.', state: 'planned' },
  ] },
  { title: 'Music & server tools', features: [
    { title: 'Music & DJ role', description: 'Review music preferences and DJ settings. Voice playback requires the dedicated Lavalink Worker.', state: 'setup', view: 'music' },
    { title: 'Discord FAQ', description: 'Publish and update a Components V2 panel with common questions and answers.', state: 'setup', view: 'discord-faq' },
    { title: 'Request composer', description: 'Prepare an order, support or payment request to paste into Discord.', state: 'available', view: 'request-composer' },
    { title: 'Command guide', description: 'Find commands, permissions, examples, and availability.', state: 'available', view: 'commands' },
    { title: 'Room template preview', description: 'Compare sample channel layouts before configuring an actual Discord server.', state: 'available', view: 'decorator' },
    { title: 'Live queue controls', description: 'Manage the Discord voice queue from the dashboard with DJ permissions.', state: 'planned' },
    { title: 'Saved playlists', description: 'Save and replay a collection of tracks in the server.', state: 'planned' },
    { title: 'Apply room templates', description: 'Server setup: pick a template and name style, preview and edit names, run a dry run, then create only what is missing. Needs a live test-server check before it is marked available.', state: 'setup', view: 'server-setup' },
    { title: 'Chambers', description: 'Joining a lobby voice channel creates a private voice room for that member, removed when empty. Requires the Member Worker.', state: 'setup', view: 'chambers' },
    { title: 'Starboard', description: 'Copy messages that reach enough reactions to a starboard channel. Requires the Member Worker.', state: 'setup', view: 'starboard' },
    { title: 'Auto delete & slowmode', description: 'Delete messages after a set time in chosen channels and set slowmode. Auto delete requires the Member Worker tick.', state: 'setup', view: 'auto-delete' },
  ] },
  { title: 'Support & progression', features: [
    { title: 'Ticket preferences', description: 'Choose the ticket category, staff role, log channel, and transcript retention.', state: 'setup', view: 'tickets' },
    { title: 'Ticket panels', description: 'Post a Components V2 panel. Members open a private ticket, staff claim it, and either side closes it.', state: 'setup', view: 'tickets' },
    { title: 'Ticket analytics', description: 'Review ticket volume, current backlog and median resolution time.', state: 'available', view: 'ticket-insights' },
    { title: 'Support inbox', description: 'See open tickets, assign staff, and track whether a ticket is waiting for a reply.', state: 'planned' },
    { title: 'Private transcripts', description: 'Open closed-ticket transcripts through a link that expires after 60 seconds, issued after a permission check.', state: 'setup', view: 'tickets' },
    { title: 'Card collection', description: 'Explore Prism cards, rarity tiers, and drop rates.', state: 'available', href: '/cards' },
    { title: 'Light · Levels', description: 'Members earn Light (XP) for chatting and eligible voice activity, level up, and receive reward roles. Includes /rank and an anonymous leaderboard. Requires the Member Worker.', state: 'setup', view: 'levels' },
    { title: 'Events', description: 'Create Discord scheduled events from the dashboard and see who is interested.', state: 'setup', view: 'events' },
    { title: 'Polls', description: 'Post native Discord polls. Each member votes once, and a retried post is not sent twice.', state: 'setup', view: 'polls' },
    { title: 'Giveaways', description: 'One entry per member, a single fair draw, reroll, and automatic ending with the Member Worker.', state: 'setup', view: 'giveaways' },
    { title: 'Rays · Custom commands', description: 'Add up to ten server slash commands that reply with your text and can give a role.', state: 'setup', view: 'custom-commands' },
    { title: 'Rays · Autoresponders', description: 'Reply to messages that match a trigger or give a role. Requires the Member Worker and the Message Content intent.', state: 'setup', view: 'autoresponders' },
    { title: 'Bot profile', description: 'Customize Prism’s nickname, bio, avatar, and banner for this Discord server.', state: 'setup', view: 'bot-profile' },
    { title: 'Sticky messages', description: 'Automatically repost a channel message after members chat. Requires the Member Worker.', state: 'setup', view: 'sticky-messages' },
    { title: 'Persistent card packs', description: 'Draw cards in Discord with credits and keep the result in a member inventory.', state: 'planned' },
    { title: 'Shards', description: 'Daily and work rewards, coin flip and dice, staff adjustments and a full transaction history with duplicate protection.', state: 'setup', view: 'shards' },
    { title: 'Profiles & Facets', description: 'Members show a profile with /profile. Award Facets (badges) or unlock them at a Light level.', state: 'setup', view: 'profiles' },
    { title: 'Prism Club overview', description: 'See the comparison between standard features and planned Club benefits.', state: 'available', view: 'club' },
  ] },
]

export type DashboardFeatureState = FeatureState

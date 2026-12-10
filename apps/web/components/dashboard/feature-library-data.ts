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
    { title: 'All settings', description: 'Search and filter the dashboard pages you can open in this server.', state: 'available', view: 'all-settings' },
    { title: 'Quick Setup', description: 'Check the selected server, channel access, and the integrations that need configuration. Overview also has an AI community summary of the last 7 days, written from totals only (no names, IDs or messages) through Vercel AI Gateway.', state: 'available', view: 'overview' },
    { title: 'Analytics & insights', description: 'Review the Discord snapshot and observed member join and leave trends when the relay is connected.', state: 'setup', view: 'analytics' },
    { title: 'Channel access', description: 'Find text channels where your account and Prism can send embeds.', state: 'setup', view: 'setup' },
    { title: 'Channel directory', description: 'Review visible Discord channels and manage names, categories, and posting locks with the required permissions.', state: 'setup', view: 'channels' },
    { title: 'Discord counters', description: 'Display member, channel or role counts in Discord channel names.', state: 'setup', view: 'discord-counters' },
    { title: 'Role directory', description: 'Inspect roles and manage names, colors, selected permissions, ordering, and assignments when permitted.', state: 'setup', view: 'roles' },
    { title: 'Feature library', description: 'Browse dashboard modules and check which features need setup.', state: 'available', view: 'features' },
    { title: 'Activity log', description: 'Filter recorded Prism events by date, module and actor.', state: 'setup', view: 'activity' },
    { title: 'Staff & managers', description: 'Give a Discord role access to chosen dashboard modules without Manage Server. Each action still checks the member’s own Discord permissions. Also download a settings backup and restore it.', state: 'setup', view: 'staff' },
  ] },
  { title: 'Moderation & safety', features: [
    { title: 'Spam protection', description: 'Configure Discord AutoMod rules for spam and excessive mentions.', state: 'setup', view: 'anti-spam' },
    { title: 'Member moderation', description: 'Kick, ban, or time out a Discord member with role hierarchy and permission checks.', state: 'setup', view: 'member-actions' },
    { title: 'Moderation cases', description: 'Record warnings with a reason from the dashboard or /warn, check them with /warns, and optionally punish automatically when warnings add up. Keeps timeouts, kicks, and bans with moderator and time. Filter by member, moderator, or type.', state: 'setup', view: 'cases' },
    { title: 'Protected roles', description: 'Exempt staff roles from dashboard moderation, raid protection, and Prism AutoMod rules.', state: 'setup', view: 'immunity' },
    { title: 'Server logs', description: 'Post message edits and deletions, joins and leaves, role changes, and channel changes to a log channel. Requires the Member Worker.', state: 'setup', view: 'server-logs' },
    { title: 'Honeypot alerts', description: 'Notify staff privately when a member posts in a specific decoy channel.', state: 'setup', view: 'honeypot' },
    { title: 'Anti-nuke', description: 'Alert your team when one account makes many destructive changes quickly, and optionally remove its dangerous roles. Requires the Member Worker.', state: 'setup', view: 'anti-nuke' },
    { title: 'Raid protection', description: 'Score joins by account age, avatar, and join bursts, act on high-risk joins, and pause invites in an emergency. Requires the Member Worker.', state: 'setup', view: 'raid' },
  ] },
  { title: 'Members & roles', features: [
    { title: 'Welcome messages', description: 'Write a message or embed for new members with an optional member card image. Delivery uses the Member Worker.', state: 'setup', view: 'welcome' },
    { title: 'Goodbye messages', description: 'Configure a separate message with an optional member card for members who leave.', state: 'setup', view: 'goodbye' },
    { title: 'Welcome DMs', description: 'Preview a welcome DM and configure its member-event delivery.', state: 'setup', view: 'welcome-dm' },
    { title: 'Boost thank-you', description: 'Post a decorated thank-you embed with the server’s boost count when someone boosts. Requires the Member Worker.', state: 'setup', view: 'boost' },
    { title: 'Invites', description: 'Review active link usage and track inferred inviters for new joins when the Member Worker is connected.', state: 'setup', view: 'invite-tracking' },
    { title: 'Verification', description: 'Let members accept the server rules to receive a role.', state: 'setup', view: 'verification' },
    { title: 'Reactions & roles', description: 'Configure opt-in roles and automatic channel reactions. Requires the Member Worker.', state: 'setup', view: 'reaction-roles' },
    { title: 'Button roles', description: 'Publish a panel so members can opt into roles you approve: Get/Remove buttons for one role, or a dropdown menu with up to 25 roles.', state: 'setup', view: 'button-roles' },
    { title: 'Refract · Auto roles', description: 'Give up to five roles when a member joins, immediately or after a delay, with role position checks. Requires the Member Worker.', state: 'setup', view: 'join-roles' },
  ] },
  { title: 'Live & announcements', features: [
    { title: 'Live alerts', description: 'Track Twitch, YouTube and TikTok accounts in one place, with custom messages, destinations and delivery status. YouTube accounts can also announce new uploads (not streams or premieres). Send test posts the saved alert once, labelled [TEST], without a live event.', state: 'setup', view: 'notifications' },
    { title: 'Announcements', description: 'Write a sale, restock or news post, reuse server templates, or import and export supported Discord JSON.', state: 'setup', view: 'embeds' },
    { title: 'Shop status', description: 'Rename a channel on a weekly schedule with the shared 10-minute cooldown. Requires the Member Worker.', state: 'setup', view: 'shop-status' },
    { title: 'Scheduled messages & reminders', description: 'Post a message once, daily or weekly, and let members set reminders with /remind. Prism sends what is due every few minutes.', state: 'setup', view: 'scheduled' },
  ] },
  { title: 'Music & server tools', features: [
    { title: 'Music settings', description: 'Enable playback and choose the Discord role that can control music.', state: 'setup', view: 'music' },
    { title: 'Live player', description: 'Control the live queue, pause or skip, and play saved playlists. Playback needs the Music Worker.', state: 'setup', view: 'music-player' },
    { title: 'Discord FAQ', description: 'Publish and update a Components V2 panel with common questions and answers.', state: 'setup', view: 'discord-faq' },
    { title: 'Request composer', description: 'Prepare an order, support or payment request to paste into Discord.', state: 'available', view: 'request-composer' },
    { title: 'Command guide', description: 'Find commands, permissions, examples, and availability.', state: 'available', view: 'commands' },
    { title: 'Apply room templates', description: 'Server setup: pick a template and name style, preview and edit names, run a dry run, then create only what is missing. Needs a live test-server check before it is marked available.', state: 'setup', view: 'server-setup' },
    { title: 'Chambers', description: 'Joining a lobby voice channel creates a private voice room for that member, removed when empty. Requires the Member Worker.', state: 'setup', view: 'chambers' },
    { title: 'Random voice panel', description: 'Post buttons that move members to a random voice channel, one with people, an empty one, or out of voice. Requires the Music Worker and Move Members.', state: 'setup', view: 'voice-roulette' },
    { title: 'Auto reaction', description: 'Set which emoji Prism adds to new messages in specific channels. Requires the Member Worker.', state: 'setup', view: 'auto-reacts' },
    { title: 'Starboard', description: 'Copy messages that reach enough reactions to a starboard channel. Requires the Member Worker.', state: 'setup', view: 'starboard' },
    { title: 'Auto delete & slowmode', description: 'Delete messages after a set time in chosen channels and set slowmode. Auto delete runs every few minutes.', state: 'setup', view: 'auto-delete' },
  ] },
  { title: 'Support & progression', features: [
    { title: 'Ticket settings', description: 'Choose where private tickets open, who can handle them, and how long transcripts are kept.', state: 'setup', view: 'tickets' },
    { title: 'Ticket panels', description: 'Publish or update the Discord message that lets members open private tickets.', state: 'setup', view: 'ticket-panels' },
    { title: 'Ticket history', description: 'Browse open and closed tickets and read saved transcripts.', state: 'setup', view: 'ticket-history' },
    { title: 'Ticket analytics', description: 'Review ticket volume, current backlog, median resolution time, time to first claim, tickets unclaimed over 24 hours and average rating.', state: 'available', view: 'ticket-insights' },
    { title: 'Card collection', description: 'Explore Prism cards, rarity tiers, and drop rates.', state: 'available', href: '/cards' },
    { title: 'Light · Levels', description: 'Members earn Light (XP) for chatting and eligible voice activity, level up, and receive reward roles. Includes /rank and an anonymous leaderboard. Requires the Member Worker.', state: 'setup', view: 'levels' },
    { title: 'Partners', description: 'Staff log partner servers with /partner. Prism posts a decorated thank-you and keeps weekly and total counts per staff member.', state: 'setup', view: 'partners' },
    { title: 'Birthdays & timed roles', description: 'Members save birthdays with /birthday; Prism greets them at midnight Bangkok time with an optional 24-hour role. Staff give roles that expire on their own with /temprole.', state: 'setup', view: 'birthdays' },
    { title: 'Spectrum & goals', description: 'Shows each member’s activity mix as a Prism colour (/spectrum), optional colour roles, and up to three shared server goals with a live progress message and rewards (/goal).', state: 'setup', view: 'spectrum-goals' },
    { title: 'Events', description: 'Create Discord scheduled events from the dashboard and see who is interested.', state: 'setup', view: 'events' },
    { title: 'Suggestions & forms', description: 'Publish a suggestion panel or custom forms (up to five questions) and review responses, with an optional role on approval.', state: 'setup', view: 'suggestions' },
    { title: 'Polls', description: 'Post native Discord polls. Each member votes once, and a retried post is not sent twice.', state: 'setup', view: 'polls' },
    { title: 'Giveaways', description: 'One entry per member, a single fair draw, reroll, and automatic ending with the Member Worker.', state: 'setup', view: 'giveaways' },
    { title: 'Rays · Custom commands', description: 'Create up to ten slash commands with custom replies, optional role rewards, and access by channel or role.', state: 'setup', view: 'custom-commands' },
    { title: 'Rays · Autoresponders', description: 'Reply to messages that match a trigger or give a role. Requires the Member Worker and the Message Content intent.', state: 'setup', view: 'autoresponders' },
    { title: 'Bot profile', description: 'Customize Prism’s nickname, name colors and effects, bio, avatar, and banner for this Discord server.', state: 'setup', view: 'bot-profile' },
    { title: 'Sticky messages', description: 'Automatically repost a channel message after members chat. Requires the Member Worker.', state: 'setup', view: 'sticky-messages' },
    { title: 'Shards', description: 'Daily and work rewards, coin flip and dice, card packs with /cards draw kept in each member’s collection, /cards trade between members (card for card, Shards or gift), staff adjustments and a full transaction history with duplicate protection.', state: 'setup', view: 'shards' },
    { title: 'Profiles & Facets', description: 'Members show a profile with /profile. Award Facets (badges) or unlock them at a Light level.', state: 'setup', view: 'profiles' },
    { title: 'Prism Club overview', description: 'See the comparison between standard features and planned Club benefits.', state: 'available', view: 'club' },
  ] },
]

export type DashboardFeatureState = FeatureState

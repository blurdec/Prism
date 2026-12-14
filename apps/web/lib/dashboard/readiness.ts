import { channelPermissions, permissionBits as p, type Permission } from '../discord/permissions'
import { isRecord } from '../notifications/template'
import { isSnowflake } from '../../types/discord'
import type { CommunitySettings } from '../community/settings'
import type { Greeting } from '../greetings/template'
import type { SafetySettings } from '../safety/settings'
import { highestRole, memberGuildPermissions, roleAbove, roleList, type HierarchyRole } from './role-hierarchy'
import type { MemberWorkerState } from './member-worker-health'
import type { DatabaseSchedulerState } from '../community/database-scheduler'
import type { MusicSources, QueueReport, ShardReport, SourceReport, TtsReport } from '../status/shards'

// Wave 4: go-live readiness. One pure evaluation of every Wave 0–3 module against the server's real
// Discord state (Prism's permissions, role order, channels) and the platform (Interactions endpoint,
// privileged intents, Member Worker). Reads only; nothing here changes Discord or the database.

/** Warn a little before Discord's 10,000-user privileged intent review. */
export const intentReviewWarnAt = 8_000

export type CheckState = 'pass' | 'fail' | 'warn' | 'unknown'
export type ReadinessCheck = { label: string; state: CheckState; fix?: string }
export type ModuleStatus = 'ready' | 'needs-setup' | 'cant-check' | 'off'
export type ModuleReadiness = { id: string; name: string; view: string; enabled: boolean; status: ModuleStatus; checks: ReadinessCheck[] }

export type InteractionsState = 'ok' | 'unset' | 'mismatch' | 'unknown'
/** null means the application could not be read, so the intent is unknown. */
export type IntentState = { members: boolean | null; messageContent: boolean | null }

// What to do when a worker is not reporting. The workers run with Docker Compose in apps/voice-worker, outside Vercel.
const WORKER_START = 'On the computer that runs the workers, open Docker Desktop and run "docker compose up -d" in apps/voice-worker. A fresh copy of the project has no apps/voice-worker/.env: run ./setup.sh there first.'
const WORKER_SETUP = 'Run ./setup.sh in apps/voice-worker, put the two tokens it prints on Vercel and redeploy, then run "docker compose up -d --build".'
const WORKER_TOKEN = 'Check DISCORD_BOT_TOKEN in apps/voice-worker/.env is the token on Vercel and Server Members Intent is on, then run "docker compose up -d".'

/** From the Music Worker's gateway report. `not-reported` means a gateway report without Lavalink state (an older worker). */
export type MusicWorkerState = 'unconfigured' | 'waiting' | 'unavailable' | 'stale' | 'not-reported' | 'connecting' | 'online'

export function musicWorkerState(report: ShardReport): MusicWorkerState {
  if (report.mode !== 'live') return report.mode
  if (!report.music) return 'not-reported'
  return report.music.lavalink === 'ready' ? 'online' : 'connecting'
}

export type Platform = {
  interactions: InteractionsState
  intents: IntentState
  memberWorker: MemberWorkerState
  /** pg_cron in the settings database; absent where the caller has not read it. */
  scheduler?: DatabaseSchedulerState | null
  musicWorker: MusicWorkerState
  /** Members across every server Prism is in, from the worker's report. Discord reviews privileged intents at 10,000. */
  reach?: number | null
  /** Music site health from the Music Worker; absent from older workers. */
  musicSources?: MusicSources | null
  /** Which TTS voice the Music Worker uses; absent from older workers. */
  ttsVoice?: TtsReport | null
  /** Whether the Music Worker can read music requests from the database; absent from older workers. */
  musicQueue?: QueueReport | null
  database: boolean
}

export type GuildSnapshot = {
  guildId: string
  botId: string
  ownerId: unknown
  roles: unknown[]
  botRoles: unknown[]
  channels: unknown[]
}

export type ReadinessInput = {
  platform: Platform
  guild: GuildSnapshot
  safety: SafetySettings | null
  community: CommunitySettings | null
  greetings: Greeting[]
  /** Dashboard Settings → Music. */
  musicEnabled: boolean
  inviteTracking?: boolean | null
  /** Enabled live-alert accounts per platform, and which platform keys the site has. null when unknown. */
  alerts?: { counts: { twitch: number; youtube: number; tiktok: number; rss?: number } | null; keys: { twitch: boolean; youtube: boolean; tiktok: boolean } }
}

// Discord application flags for privileged gateway intents (full or limited approval both count).
const appFlags = { members: [1 << 14, 1 << 15], messageContent: [1 << 18, 1 << 19] } as const

export function readIntents(application: unknown): IntentState {
  if (!isRecord(application) || typeof application.flags !== 'number') return { members: null, messageContent: null }
  const flags = application.flags
  return {
    members: appFlags.members.some(flag => (flags & flag) !== 0),
    messageContent: appFlags.messageContent.some(flag => (flags & flag) !== 0),
  }
}

export function readInteractions(application: unknown, origin: string | null): InteractionsState {
  if (!isRecord(application)) return 'unknown'
  const url = application.interactions_endpoint_url
  if (typeof url !== 'string' || !url) return 'unset'
  if (!origin) return 'unknown'
  try {
    const parsed = new URL(url)
    return parsed.origin === origin && parsed.pathname.replace(/\/$/, '') === '/api/discord/interactions' ? 'ok' : 'mismatch'
  } catch {
    return 'mismatch'
  }
}

type Channel = { id: string; name: string; type: number; overwrites: unknown[] }

function channelList(channels: unknown[]): Channel[] {
  return channels.flatMap(channel => isRecord(channel) && isSnowflake(channel.id) && typeof channel.name === 'string'
    && typeof channel.type === 'number' && Array.isArray(channel.permission_overwrites)
    ? [{ id: channel.id, name: channel.name, type: channel.type, overwrites: channel.permission_overwrites as unknown[] }] : [])
}

const labels: Partial<Record<Permission, string>> = {
  VIEW_CHANNEL: 'View Channel', SEND_MESSAGES: 'Send Messages', EMBED_LINKS: 'Embed Links', READ_MESSAGE_HISTORY: 'Read Message History',
  MANAGE_MESSAGES: 'Manage Messages', MANAGE_CHANNELS: 'Manage Channels', MANAGE_ROLES: 'Manage Roles', MOVE_MEMBERS: 'Move Members',
  VIEW_AUDIT_LOG: 'View Audit Log', MODERATE_MEMBERS: 'Timeout Members', KICK_MEMBERS: 'Kick Members', BAN_MEMBERS: 'Ban Members',
  MANAGE_GUILD: 'Manage Server', CONNECT: 'Connect', SPEAK: 'Speak', SET_VOICE_CHANNEL_STATUS: 'Set Voice Channel Status',
}
const label = (permission: Permission) => labels[permission] ?? permission

/** Evaluates every module. The input is never mutated, so repeated runs return the same result. */
/** /tts speaks with Google Translate's unofficial voice unless the owner added a Cloud Text-to-Speech key. */
/** Dashboard controls, /play and /tts reach the Music Worker only through prism.music_commands in the database. */
export function musicQueueCheck(queue: QueueReport): ReadinessCheck {
  const label = 'Music requests reach the Music Worker'
  if (queue.state === 'ok') return { label, state: 'pass' }
  const setting = 'PRISM_MUSIC_DATABASE_URL in apps/voice-worker/.env'
  const restart = 'then run "docker compose up -d --force-recreate music" in apps/voice-worker.'
  const code = queue.code ?? ''
  const login = 'Run ./music-database-login.sh in apps/voice-worker: it gives the worker a database login of its own, so the website\'s password isn\'t needed.'
  const fix = code === '28P01' || code === '28000' ? `The Music Worker can't sign in to the database with ${setting}. ${login}`
    : code === 'XX000' ? `The database pooler doesn't know the user in ${setting}. ${login}`
    : code === '42P01' || code === '3F000' ? `The database in ${setting} has no Prism tables. Use the same Supabase project as SUPABASE_DATABASE_URL on Vercel; ${restart}`
    : ['ENOTFOUND', 'EAI_AGAIN', 'ETIMEDOUT', 'ECONNREFUSED', 'ENETUNREACH', 'CONNECT_TIMEOUT'].includes(code)
      ? `The Music Worker can't reach the database host in ${setting} (${code}). Use the Session pooler address (…pooler.supabase.com) and check the worker computer is online; ${restart}`
    : `The Music Worker can't read music requests from the database${code ? ` (${code})` : ''}, so dashboard controls, /play and /tts get no answer. Read "docker compose logs --tail=20 music" in apps/voice-worker and check ${setting}.`
  return { label, state: 'fail', fix }
}

export function ttsVoiceCheck(tts: TtsReport): ReadinessCheck {
  const label = 'Licensed TTS voice'
  if (tts.voice === 'translate') return { label, state: 'warn', fix: "TTS uses Google Translate's free, unofficial voice, which can stop working. Add GOOGLE_TTS_API_KEY to the worker's .env (apps/voice-worker/README.md → Licensed TTS voice)." }
  if (tts.fallback >= 3 && tts.fallback > tts.cloud) return { label, state: 'warn', fix: `${tts.fallback} of the last ${tts.fallback + tts.cloud} lines this hour fell back to the Translate voice. Check the Cloud Text-to-Speech API is enabled for the key and that Lavalink can reach the worker (PRISM_TTS_URL).` }
  return { label, state: 'pass' }
}

export function evaluateReadiness(input: ReadinessInput): ModuleReadiness[] {
  const { platform, guild } = input
  const roles = roleList(guild.roles)
  const channels = channelList(guild.channels)
  const botBits = memberGuildPermissions(roles, guild.botId, guild.ownerId, guild.guildId, guild.botRoles)
  const botTop = highestRole(roles, guild.botRoles)
  const hasDiscord = roles.length > 0

  // ---- shared checks ----
  const worker = (purpose: string): ReadinessCheck => {
    const state = platform.memberWorker
    if (state === 'online') return { label: 'Member Worker online', state: 'pass' }
    if (state === 'unavailable') return { label: 'Member Worker status', state: 'unknown', fix: 'The dashboard could not read the Worker status. Reload to try again.' }
    const reason = state === 'unconfigured' ? `PRISM_MEMBER_EVENTS_TOKEN is not set on Vercel. ${WORKER_SETUP}`
      : state === 'waiting' ? `No report from the Worker yet. ${WORKER_START}`
      : state === 'stale' ? `The last Worker report is older than 3 minutes. ${WORKER_START}`
      : `The Worker reports it is disconnected from Discord. ${WORKER_TOKEN}`
    return { label: 'Member Worker online', state: 'fail', fix: `${reason} It must run so ${purpose}.` }
  }
  // Timed jobs run every minute from pg_cron in the database or the Member Worker. GitHub's scheduled Action is a
  // last resort only: it starts hours late.
  const timedJobsOnTime = platform.scheduler === 'running' || platform.memberWorker === 'online'
  const timedJobs = (): ReadinessCheck => {
    if (platform.scheduler === 'running') return { label: 'Timed jobs every minute (database scheduler)', state: 'pass' }
    if (platform.memberWorker === 'online') return { label: 'Timed jobs every minute (Member Worker)', state: 'pass' }
    if (platform.scheduler === 'unavailable') return { label: 'Timed jobs on time', state: 'unknown', fix: 'The dashboard could not read the database scheduler. Reload to try again.' }
    const reason = platform.scheduler === 'missing' || platform.scheduler === undefined || platform.scheduler === null
      ? 'The database scheduler is not installed. Redeploy so the build applies the newest migration.'
      : 'The database scheduler has not called Prism in the last 3 minutes. In Supabase → Integrations → Cron, check that the job prism-community-tick is active and its runs succeed.'
    return { label: 'Timed jobs on time', state: 'warn', fix: `${reason} Until then timed jobs wait for the GitHub Action, which can start hours late, or the Member Worker.` }
  }
  const interactions = (): ReadinessCheck => {
    switch (platform.interactions) {
      case 'ok': return { label: 'Interactions endpoint', state: 'pass' }
      case 'unknown': return { label: 'Interactions endpoint', state: 'unknown', fix: 'Discord did not return Prism’s application. Check the bot token.' }
      case 'unset': return { label: 'Interactions endpoint', state: 'fail', fix: 'Set Interactions Endpoint URL in the Discord Developer Portal to this site’s /api/discord/interactions.' }
      case 'mismatch': return { label: 'Interactions endpoint', state: 'fail', fix: 'The Interactions Endpoint URL in the Developer Portal points somewhere else. Set it to this site’s /api/discord/interactions.' }
    }
  }
  const intent = (key: keyof IntentState, name: string, required: boolean): ReadinessCheck => {
    const value = platform.intents[key]
    if (value === null) return { label: name, state: 'unknown', fix: 'Discord did not return Prism’s application flags.' }
    const reach = platform.reach ?? 0
    if (value && reach >= intentReviewWarnAt) return { label: name, state: 'warn', fix: `Prism reaches about ${reach.toLocaleString('en-US')} members. Discord reviews privileged intents at 10,000 users and again every year: keep the answers in docs/discord-intents.md ready and apply when the Developer Portal asks.` }
    return value ? { label: name, state: 'pass' }
      : { label: name, state: required ? 'fail' : 'warn', fix: `Turn on ${name} under Bot → Privileged Gateway Intents in the Developer Portal.` }
  }
  const database = (): ReadinessCheck => platform.database ? { label: 'Settings database', state: 'pass' }
    : { label: 'Settings database', state: 'unknown', fix: 'The settings database could not be read. Reload to try again.' }
  const guildPermission = (permission: Permission, why: string, required = true): ReadinessCheck => {
    if (!hasDiscord) return { label: `Prism: ${label(permission)}`, state: 'unknown', fix: 'Discord did not return this server’s roles.' }
    return (botBits & p[permission]) !== 0n ? { label: `Prism: ${label(permission)}`, state: 'pass' }
      : { label: `Prism: ${label(permission)}`, state: required ? 'fail' : 'warn', fix: `Give Prism’s role ${label(permission)} ${why}.` }
  }
  const channel = (id: string | null | undefined, what: string, types: number[], need: Permission[]): ReadinessCheck[] => {
    const name = `${what} channel`
    if (!id) return [{ label: name, state: 'fail', fix: `Choose a ${what.toLowerCase()} channel.` }]
    if (!hasDiscord) return [{ label: name, state: 'unknown', fix: 'Discord did not return this server’s channels.' }]
    const found = channels.find(entry => entry.id === id)
    if (!found) return [{ label: name, state: 'fail', fix: `The selected ${what.toLowerCase()} channel was deleted, or Prism can’t see it (Discord hides channels Prism can’t view). Give Prism’s role View Channel there, or choose it again.` }]
    if (!types.includes(found.type)) return [{ label: `${name} #${found.name}`, state: 'fail', fix: `#${found.name} is the wrong kind of channel. Choose it again.` }]
    const bits = guild.ownerId === guild.botId ? (1n << 64n) - 1n
      : channelPermissions(guild.guildId, guild.botId, guild.botRoles, guild.roles, found.overwrites)
    const missing = need.filter(permission => (bits & p[permission]) === 0n)
    return [missing.length
      ? { label: `${name} #${found.name}`, state: 'fail', fix: `Prism needs ${missing.map(label).join(', ')} in #${found.name}.` }
      : { label: `${name} #${found.name}`, state: 'pass' }]
  }
  const assignable = (ids: (string | null | undefined)[], what: string): ReadinessCheck[] => {
    const wanted = ids.filter((id): id is string => !!id)
    if (!wanted.length) return []
    if (!hasDiscord) return [{ label: what, state: 'unknown', fix: 'Discord did not return this server’s roles.' }]
    const problems: string[] = []
    for (const id of wanted) {
      const role = roles.find(entry => entry.id === id)
      if (!role) problems.push('a deleted role')
      else if (role.managed || role.id === guild.guildId) problems.push(`@${role.name} (managed by Discord or an integration)`)
      else if (!roleAbove(botTop, role)) problems.push(`@${role.name} (above Prism’s highest role)`)
    }
    return [problems.length
      ? { label: what, state: 'fail', fix: `Prism can’t give ${problems.join(', ')}. Move Prism’s role higher or choose another role.` }
      : { label: what, state: 'pass' }]
  }
  const existingRoles = (ids: string[], what: string): ReadinessCheck[] => {
    if (!ids.length) return []
    if (!hasDiscord) return [{ label: what, state: 'unknown', fix: 'Discord did not return this server’s roles.' }]
    const missing = ids.filter(id => !roles.some((role: HierarchyRole) => role.id === id)).length
    return [missing ? { label: what, state: 'fail', fix: `${missing} selected ${missing === 1 ? 'role was' : 'roles were'} deleted. Choose again.` } : { label: what, state: 'pass' }]
  }

  const safety = input.safety
  const community = input.community
  const modules: ModuleReadiness[] = []
  const add = (id: string, name: string, view: string, enabled: boolean, checks: ReadinessCheck[]) => {
    const blocking = checks.some(check => check.state === 'fail')
    const unknown = checks.some(check => check.state === 'unknown')
    // Without settings we can't tell whether a module is on, so nothing is reported as off or ready.
    if (!platform.database) return modules.push({ id, name, view, enabled: false, checks: [database(), ...checks], status: 'cant-check' })
    modules.push({ id, name, view, enabled, checks, status: !enabled ? 'off' : blocking ? 'needs-setup' : unknown ? 'cant-check' : 'ready' })
  }
  const text = ['VIEW_CHANNEL', 'SEND_MESSAGES', 'EMBED_LINKS'] as Permission[]

  // ---- Wave 0: Welcome & Goodbye ----
  for (const [kind, name, view] of [['welcome', 'Welcome messages', 'welcome'], ['goodbye', 'Goodbye messages', 'goodbye'], ['welcome-dm', 'Welcome DMs', 'welcome-dm']] as const) {
    const rule = input.greetings.find(entry => entry.kind === kind)
    add(view, name, view, !!rule?.enabled, [
      worker('members joining and leaving reach Prism'),
      intent('members', 'Server Members Intent', true),
      ...(kind === 'welcome-dm' ? [] : channel(rule?.channelId, kind === 'welcome' ? 'Welcome' : 'Goodbye', [0, 5], text)),
    ])
  }

  add('channel-overrides', 'Channel permissions', 'channels', true, [
    guildPermission('MANAGE_CHANNELS', 'to edit channel permissions'),
    guildPermission('MANAGE_ROLES', 'to edit role overrides below Prism'),
  ])

  // ---- Wave 1: moderation and safety ----
  const joinRoles = safety?.joinRoles
  add('join-roles', 'Refract · Auto roles', 'join-roles', !!joinRoles?.enabled && joinRoles.roleIds.length > 0, [
    worker('new members get their roles'), intent('members', 'Server Members Intent', true),
    guildPermission('MANAGE_ROLES', 'to give roles'), ...assignable(joinRoles?.roleIds ?? [], 'Auto roles below Prism'),
  ])
  const raid = safety?.raidProtection
  const raidPermission = raid?.action === 'timeout' ? 'MODERATE_MEMBERS' : raid?.action === 'kick' ? 'KICK_MEMBERS' : raid?.action === 'ban' ? 'BAN_MEMBERS' : null
  add('raid', 'Raid protection', 'raid', !!raid?.enabled, [
    worker('joins are scored'), intent('members', 'Server Members Intent', true),
    ...(raidPermission ? [guildPermission(raidPermission, `for the ${raid!.action} action`)] : []),
    ...(raid?.autoLockdown ? [guildPermission('MANAGE_GUILD', 'to pause invites during a lockdown')] : []),
  ])
  const logs = safety?.serverLogs
  const logsOn = !!logs?.channelId && Object.values(logs.events).some(Boolean)
  add('server-logs', 'Server logs', 'server-logs', logsOn, [
    worker('Discord events reach the log'), ...channel(logs?.channelId, 'Log', [0, 5], text),
    ...(logs?.events.messages ? [intent('messageContent', 'Message Content Intent', false)] : []),
  ])
  add('immunity', 'Protected roles', 'immunity', (safety?.immunityRoles.roleIds.length ?? 0) > 0,
    existingRoles(safety?.immunityRoles.roleIds ?? [], 'Protected roles exist'))

  // ---- Wave 2: community ----
  const tickets = community?.tickets
  add('tickets', 'Tickets', 'tickets', !!tickets?.enabled, [
    interactions(), database(), guildPermission('MANAGE_CHANNELS', 'to open ticket channels'), guildPermission('MANAGE_ROLES', 'to set ticket and guest access'),
    ...(tickets?.transcripts ? [guildPermission('READ_MESSAGE_HISTORY', 'to save ticket transcripts')] : []),
    ...channel(tickets?.categoryId, 'Ticket category', [4], ['VIEW_CHANNEL', 'MANAGE_CHANNELS']),
    ...existingRoles(tickets?.staffRoleId ? [tickets.staffRoleId] : [], 'Staff role exists'),
    ...(tickets?.logChannelId ? channel(tickets.logChannelId, 'Ticket log', [0, 5], text) : []),
    ...(tickets?.panelChannelId ? [] : [{ label: 'Ticket panel published', state: 'warn' as const, fix: 'Publish the ticket panel from the Tickets page.' }]),
  ])
  add('giveaways', 'Giveaways', 'giveaways', !!community, [
    interactions(), database(), guildPermission('SEND_MESSAGES', 'to announce giveaway winners'),
    timedJobsOnTime ? timedJobs()
      : { ...timedJobs(), label: 'Automatic giveaway draws', fix: `${timedJobs().fix ?? ''} Staff can still end giveaways manually.`.trim() },
  ])
  const inviteChecks = [
    interactions(), database(), worker('Discord forwards member joins'), intent('members', 'Server Members Intent', true),
    guildPermission('MANAGE_GUILD', 'to read invite counters'),
  ]
  add('invite-tracking', 'Invite tracking', 'invite-tracking', input.inviteTracking === true, inviteChecks)
  const inviteReadiness = modules.at(-1)!
  if (input.inviteTracking === null) {
    inviteReadiness.checks.push({ label: 'Invite tracking settings', state: 'unknown', fix: 'Open Invites and reload the report.' })
    inviteReadiness.status = 'cant-check'
  }
  const levels = community?.levels
  add('levels', 'Light · Levels', 'levels', !!levels?.enabled, [
    worker('messages earn Light'), interactions(), database(),
    ...(levels?.rewards.length ? [guildPermission('MANAGE_ROLES', 'to give reward roles'), ...assignable(levels.rewards.map(reward => reward.roleId), 'Reward roles below Prism')] : []),
    ...(levels?.announce && levels.announceChannelId ? channel(levels.announceChannelId, 'Level-up', [0, 5], text) : []),
  ])
  add('custom-commands', 'Rays · Custom commands', 'custom-commands', (community?.customCommands.length ?? 0) > 0, [
    interactions(), ...assignable(community?.customCommands.map(command => command.roleId) ?? [], 'Command roles below Prism'),
  ])
  add('autoresponders', 'Rays · Autoresponders', 'autoresponders', (community?.autoresponders.some(rule => rule.enabled) ?? false), [
    worker('messages are matched'), intent('messageContent', 'Message Content Intent', true),
    ...assignable(community?.autoresponders.map(rule => rule.roleId) ?? [], 'Autoresponder roles below Prism'),
  ])

  // ---- Wave 3: server tools ----
  add('shards', 'Shards', 'shards', !!community?.shards.enabled, [interactions(), database()])
  add('profiles', 'Profiles & Facets', 'profiles', !!community?.profiles.enabled, [interactions(), database()])
  const chambers = community?.chambers
  add('chambers', 'Chambers', 'chambers', !!chambers?.enabled, [
    worker('lobby joins create Chambers'), interactions(), database(),
    guildPermission('MANAGE_CHANNELS', 'to create and delete Chambers'), guildPermission('MOVE_MEMBERS', 'to move members into their Chamber'),
    guildPermission('MANAGE_ROLES', 'to lock, hide and change Chamber ownership'),
    ...channel(chambers?.lobbyChannelId, 'Lobby voice', [2], ['VIEW_CHANNEL', 'CONNECT', 'MOVE_MEMBERS']),
    ...(chambers?.categoryId ? channel(chambers.categoryId, 'Chamber category', [4], ['VIEW_CHANNEL', 'MANAGE_CHANNELS']) : []),
  ])
  const starboard = community?.starboard
  add('starboard', 'Starboard', 'starboard', !!starboard?.enabled, [
    worker('reactions are counted'), guildPermission('READ_MESSAGE_HISTORY', 'to read starred messages'),
    ...channel(starboard?.channelId, 'Starboard', [0, 5], text),
    intent('messageContent', 'Message Content Intent', false),
  ])
  add('scheduled', 'Scheduled messages & reminders', 'scheduled', !!community?.reminders.enabled, [
    timedJobs(), interactions(), database(),
  ])
  const rules = community?.autoDelete.rules ?? []
  add('auto-delete', 'Auto delete', 'auto-delete', rules.length > 0, [
    timedJobs(),
    ...rules.flatMap(rule => channel(rule.channelId, 'Auto delete', [0, 5, 15], ['VIEW_CHANNEL', 'READ_MESSAGE_HISTORY', 'MANAGE_MESSAGES'])),
  ])
  const managers = community?.staff.managers ?? []
  add('staff', 'Staff & managers', 'staff', managers.length > 0, existingRoles(managers.map(manager => manager.roleId), 'Manager roles exist'))
  const antiNuke = community?.antiNuke
  add('anti-nuke', 'Anti-nuke', 'anti-nuke', !!antiNuke?.enabled, [
    worker('audit log entries are watched'), guildPermission('VIEW_AUDIT_LOG', 'to read the audit log'),
    ...(antiNuke?.mode === 'strip' ? [guildPermission('MANAGE_ROLES', 'to remove dangerous roles')] : []),
    ...channel(antiNuke?.logChannelId, 'Alert', [0, 5], text),
  ])
  // ---- Forms ----
  const openForms = community?.forms.forms.filter(form => form.enabled) ?? []
  add('forms', 'Forms', 'suggestions', openForms.length > 0, [
    interactions(), database(),
    ...openForms.flatMap(form => channel(form.reviewChannelId, `“${form.title}” review`, [0, 5], text)),
    ...(openForms.some(form => form.approveRoleId) ? [guildPermission('MANAGE_ROLES', 'to give approval roles')] : []),
    ...assignable(openForms.map(form => form.approveRoleId), 'Approval roles below Prism'),
    ...openForms.filter(form => !form.panelMessageId).map(form => ({ label: `“${form.title}” panel published`, state: 'warn' as const, fix: 'Publish the form panel from the Forms section.' })),
  ])
  // ---- Music (Lavalink Worker) ----
  const musicWorker = (): ReadinessCheck => {
    const state = platform.musicWorker
    if (state === 'online') return { label: 'Music Worker and Lavalink online', state: 'pass' }
    if (state === 'unavailable') return { label: 'Music Worker status', state: 'unknown', fix: 'The dashboard could not read the Music Worker status. Reload to try again.' }
    const fix = state === 'unconfigured' ? `PRISM_SHARD_STATUS_TOKEN is not set on Vercel. ${WORKER_SETUP}`
      : state === 'waiting' ? `No report from the Music Worker yet. ${WORKER_START}`
      : state === 'stale' ? `The last Music Worker report is older than 90 seconds. ${WORKER_START}`
      : state === 'not-reported' ? 'The running worker is too old to report Lavalink. Run "git pull", then "docker compose up -d --build" in apps/voice-worker.'
      : 'The Music Worker is connected to Discord but its Lavalink node is not ready. Read "docker compose logs --tail=50 lavalink music" in apps/voice-worker. With your own node in LAVALINK_URL, check it is running and the worker computer can reach it (100.x addresses need Tailscale there). To run Lavalink on the worker computer instead, set LAVALINK_URL=http://lavalink:2333 and COMPOSE_PROFILES=lavalink in apps/voice-worker/.env, then run "docker compose up -d".'
    return { label: 'Music Worker and Lavalink online', state: 'fail', fix }
  }
  const sourceCheck = (name: string, source: SourceReport | undefined, fallback: string): ReadinessCheck => {
    const label = `${name} search and playback`
    if (platform.musicWorker !== 'online' || !source) return { label, state: 'unknown', fix: 'Shown once the current Music Worker reports with Lavalink online.' }
    if (source.search === 'unknown') return { label, state: 'unknown', fix: 'The Music Worker has not finished its first search test yet.' }
    if (source.search === 'failing') return { label, state: 'warn', fix: `${name} searches fail on this Lavalink node. ${fallback}` }
    if (source.failures >= 3 && source.failures > source.plays) return { label, state: 'warn', fix: `${source.failures} of the last ${source.failures + source.plays} ${name} songs failed to play this hour. ${fallback}` }
    return { label, state: 'pass' }
  }
  const sources = platform.musicSources ?? undefined
  const youtubeFix = 'Update youtube-plugin in lavalink/application.yml to the newest release, and consider a remote cipher server (see apps/voice-worker/README.md). Songs fall back to SoundCloud meanwhile.'
  const bothDown = sources?.youtube.search === 'failing' && sources.soundcloud.search === 'failing'
  // Shown only while the worker is online and reports it; offline already fails musicWorker().
  const queueCheck = platform.musicWorker === 'online' && platform.musicQueue ? [musicQueueCheck(platform.musicQueue)] : []
  add('music', 'Music', 'music', input.musicEnabled, [
    musicWorker(), ...queueCheck,
    // Only workers that report source health get these checks; an older worker keeps its earlier status.
    ...(sources ? [
      sourceCheck('YouTube', sources.youtube, youtubeFix),
      bothDown ? { label: 'At least one music site works', state: 'fail' as const, fix: 'Neither YouTube nor SoundCloud searches work, so no song can be found. Check the Lavalink host can reach them.' }
        : sourceCheck('SoundCloud', sources.soundcloud, 'SoundCloud plays through the Soundy plugin, as Lavalink\'s own SoundCloud source can\'t play its current streams. Check the lavalink-plugins-folder log says "Installed Soundy" or "already installed", that /v4/info lists the soundy plugin, and that the Lavalink host can reach soundcloud.com (see apps/voice-worker/README.md).'),
    ] : []),
    guildPermission('CONNECT', 'to join voice channels'), guildPermission('SPEAK', 'to play audio'),
    guildPermission('SET_VOICE_CHANNEL_STATUS', 'to show the playing song as the voice channel status', false),
  ])
  // /tts and /focus speak through the same Music Worker and Lavalink.
  add('tts-focus', 'TTS & focus room', 'music', input.musicEnabled, [
    musicWorker(), ...queueCheck, interactions(), intent('messageContent', 'Message Content Intent', true),
    ...(platform.ttsVoice ? [ttsVoiceCheck(platform.ttsVoice)] : []),
    guildPermission('CONNECT', 'to join voice channels'), guildPermission('SPEAK', 'to speak'),
  ])

  // ---- Shop kit and newer modules ----
  const boost = input.greetings.find(entry => entry.kind === 'boost')
  add('boost', 'Boost thank-you', 'boost', !!boost?.enabled, [
    worker('boosts reach Prism'), intent('members', 'Server Members Intent', true), ...channel(boost?.channelId, 'Boost', [0, 5], text),
  ])
  const partners = community?.partners
  add('partners', 'Partners', 'partners', !!partners?.enabled, [
    interactions(), database(), ...channel(partners?.channelId, 'Partner', [0, 5], text),
    ...existingRoles(partners?.staffRoleId ? [partners.staffRoleId] : [], 'Partner staff role exists'),
  ])
  const birthdays = community?.birthdays
  add('birthdays', 'Birthdays', 'birthdays', !!birthdays?.enabled, [
    interactions(), database(), timedJobs(), ...channel(birthdays?.channelId, 'Birthday', [0, 5], text),
    ...(birthdays?.roleId ? [guildPermission('MANAGE_ROLES', 'to give the birthday role'), ...assignable([birthdays.roleId], 'Birthday role can be given')] : []),
  ])
  add('timed-roles', 'Timed roles', 'birthdays', !!community?.timedRoles?.enabled, [
    interactions(), database(), timedJobs(), guildPermission('MANAGE_ROLES', 'to give and remove timed roles'),
  ])
  add('mod-commands', 'Moderation commands', 'cases', !!community?.modCommands.enabled, [
    interactions(), database(), guildPermission('MODERATE_MEMBERS', 'for /timeout and /untimeout'), guildPermission('KICK_MEMBERS', 'for /kick'),
    guildPermission('BAN_MEMBERS', 'for /ban and /unban'), guildPermission('MANAGE_MESSAGES', 'for /purge'),
  ])
  const alerts = input.alerts
  if (alerts) {
    const counts = alerts.counts
    const on = !!counts && counts.twitch + counts.youtube + counts.tiktok + (counts.rss ?? 0) > 0
    const key = (platform: 'twitch' | 'youtube' | 'tiktok', name: string, variables: string): ReadinessCheck[] => !counts || counts[platform] === 0 ? []
      : alerts.keys[platform] ? [{ label: `${name} key`, state: 'pass' }]
      : [{ label: `${name} key`, state: 'fail', fix: platform === 'tiktok'
        ? 'TikTok alerts need the TikTok relay, which is not built yet. Remove the TikTok account or wait for the relay.'
        : `Add ${variables} on Vercel (Settings → Environment Variables, Production), then redeploy.` }]
    add('live-alerts', 'Live alerts', 'notifications', on, [
      database(), timedJobs(),
      ...key('twitch', 'Twitch', 'TWITCH_CLIENT_ID, TWITCH_CLIENT_SECRET and TWITCH_EVENTSUB_SECRET'),
      ...key('youtube', 'YouTube', 'YOUTUBE_DATA_API_KEY'),
      ...key('tiktok', 'TikTok', 'TIKTOK_LIVE_RELAY_SECRET'),
    ])
  }
  return modules
}

export function readinessSummary(modules: ModuleReadiness[]) {
  const count = (status: ModuleStatus) => modules.filter(module => module.status === status).length
  return { ready: count('ready'), needsSetup: count('needs-setup'), cantCheck: count('cant-check'), off: count('off') }
}

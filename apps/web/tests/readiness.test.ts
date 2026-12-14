import assert from 'node:assert/strict'
import { test } from 'node:test'
import { defaultCommunity, type CommunitySettings } from '../lib/community/settings'
import { permissionBits as p } from '../lib/discord/permissions'
import { evaluateReadiness, musicQueueCheck, musicWorkerState, readinessSummary, readInteractions, readIntents, ttsVoiceCheck, type Platform, type ReadinessInput } from '../lib/dashboard/readiness'
import { defaultSafety } from '../lib/safety/settings'

const id = (n: number) => String(1600000000000000000n + BigInt(n))
const guildId = id(0)
const botId = id(1)
const botRole = id(2)
const lowRole = id(3)
const highRole = id(4)
const textChannel = id(10)
const lobby = id(11)
const category = id(12)
const mask = (...keys: (keyof typeof p)[]) => keys.reduce((value, key) => value | p[key], 0n).toString()

const everyone = { id: guildId, name: '@everyone', position: 0, managed: false, permissions: mask('VIEW_CHANNEL', 'SEND_MESSAGES', 'EMBED_LINKS', 'CONNECT') }
const roles = (botPermissions: string) => [
  everyone,
  { id: botRole, name: 'Prism', position: 5, managed: true, permissions: botPermissions, tags: { bot_id: botId } },
  { id: lowRole, name: 'Member', position: 2, managed: false, permissions: '0' },
  { id: highRole, name: 'Moderator', position: 9, managed: false, permissions: '0' },
]
const channels = [
  { id: textChannel, name: 'general', type: 0, permission_overwrites: [] },
  { id: lobby, name: 'Join to create', type: 2, permission_overwrites: [] },
  { id: category, name: 'Chambers', type: 4, permission_overwrites: [] },
]
const platform: Platform = { interactions: 'ok', intents: { members: true, messageContent: true }, memberWorker: 'online', musicWorker: 'online', database: true }

function community(change: (settings: CommunitySettings) => void) {
  const settings = defaultCommunity()
  change(settings)
  return settings
}

function input(overrides: Partial<ReadinessInput> = {}, botPermissions = mask('MANAGE_CHANNELS', 'MOVE_MEMBERS', 'MANAGE_ROLES', 'READ_MESSAGE_HISTORY', 'VIEW_AUDIT_LOG')): ReadinessInput {
  return {
    platform,
    guild: { guildId, botId, ownerId: id(99), roles: roles(botPermissions), botRoles: [botRole], channels },
    safety: defaultSafety(), community: defaultCommunity(), greetings: [], musicEnabled: false,
    ...overrides,
  }
}
const find = (result: ReturnType<typeof evaluateReadiness>, moduleId: string) => result.find(module => module.id === moduleId)!

test('the channel editor checks permissions independently of optional modules', () => {
  const result = evaluateReadiness(input({ safety: null, community: null, alerts: { counts: null, keys: { twitch: false, youtube: false, tiktok: false } } }))
  assert.equal(result.length, 31)
  assert.equal(find(result, 'channel-overrides').status, 'ready')
  assert.equal(find(evaluateReadiness(input({}, mask('MANAGE_CHANNELS'))), 'channel-overrides').status, 'needs-setup')
  assert.ok(result.filter(module => module.id !== 'channel-overrides').every(module => module.status === 'off' && !module.enabled))
  assert.deepEqual(readinessSummary(result), { ready: 1, needsSetup: 0, cantCheck: 0, off: result.length - 1 })
})

test('a configured Chamber is ready only when Prism has Move Members and the lobby is a voice channel', () => {
  const settings = community(value => { value.chambers = { ...value.chambers, enabled: true, lobbyChannelId: lobby, categoryId: category } })
  assert.equal(find(evaluateReadiness(input({ community: settings })), 'chambers').status, 'ready')

  const missing = find(evaluateReadiness(input({ community: settings }, mask('MANAGE_CHANNELS', 'MANAGE_ROLES'))), 'chambers')
  assert.equal(missing.status, 'needs-setup')
  const move = missing.checks.find(check => check.label === 'Prism: Move Members')
  assert.equal(move?.state, 'fail')
  assert.match(move?.fix ?? '', /Move Members/)

  const wrongType = community(value => { value.chambers = { ...value.chambers, enabled: true, lobbyChannelId: textChannel, categoryId: category } })
  const lobbyCheck = find(evaluateReadiness(input({ community: wrongType })), 'chambers').checks.find(check => check.label.startsWith('Lobby voice'))
  assert.equal(lobbyCheck?.state, 'fail')
})

test('a channel overwrite that denies Prism Send Messages fails the Starboard channel check', () => {
  const settings = community(value => { value.starboard = { ...value.starboard, enabled: true, channelId: textChannel } })
  const denied = channels.map(channel => channel.id === textChannel
    ? { ...channel, permission_overwrites: [{ id: botRole, type: 0, allow: '0', deny: mask('SEND_MESSAGES') }] } : channel)
  const base = input({ community: settings })
  const result = find(evaluateReadiness({ ...base, guild: { ...base.guild, channels: denied } }), 'starboard')
  assert.equal(result.status, 'needs-setup')
  assert.match(result.checks.find(check => check.state === 'fail')?.fix ?? '', /Send Messages in #general/)
})

test('a deleted channel or a role above Prism is reported with a fix', () => {
  const settings = community(value => { value.antiNuke = { ...value.antiNuke, enabled: true, logChannelId: id(50) } })
  const nuke = find(evaluateReadiness(input({ community: settings })), 'anti-nuke')
  assert.equal(nuke.status, 'needs-setup')
  assert.match(nuke.checks.find(check => check.state === 'fail')?.fix ?? '', /was deleted, or Prism can’t see it/)

  const safety = defaultSafety()
  safety.joinRoles = { ...safety.joinRoles, enabled: true, roleIds: [lowRole, highRole] }
  const join = find(evaluateReadiness(input({ safety })), 'join-roles')
  assert.equal(join.status, 'needs-setup')
  assert.match(join.checks.find(check => check.label === 'Auto roles below Prism')?.fix ?? '', /@Moderator \(above Prism/)
})

test('platform gaps: no Worker, no Interactions endpoint and Message Content off', () => {
  const settings = community(value => {
    value.shards = { ...value.shards, enabled: true }
    value.autoresponders = [{ id: 'abcd1234', trigger: 'hi', match: 'exact', response: 'hello', roleId: null, cooldownSeconds: 0, channelIds: [], enabled: true, ignoredChannelIds: [], requiredRoleIds: [], ignoredRoleIds: [], replyStyle: 'text', embedTitle: '', embedColor: '#a78bfa' }]
  })
  const result = evaluateReadiness(input({ community: settings, platform: {
    ...platform, interactions: 'unset', memberWorker: 'unconfigured', intents: { members: true, messageContent: false } } }))
  assert.equal(find(result, 'shards').status, 'needs-setup')
  const responders = find(result, 'autoresponders')
  assert.deepEqual(responders.checks.filter(check => check.state === 'fail').map(check => check.label), ['Member Worker online', 'Message Content Intent'])
})

test('an offline Worker says how to start it, and a fresh copy says to run setup first', () => {
  const settings = community(value => { value.levels = { ...value.levels, enabled: true } })
  const memberFix = (memberWorker: Platform['memberWorker']) =>
    find(evaluateReadiness(input({ community: settings, platform: { ...platform, memberWorker } })), 'levels').checks.find(check => check.label === 'Member Worker online')?.fix ?? ''
  for (const state of ['stale', 'waiting'] as const) {
    assert.match(memberFix(state), /open Docker Desktop and run "docker compose up -d" in apps\/voice-worker/, state)
    assert.match(memberFix(state), /no apps\/voice-worker\/\.env: run \.\/setup\.sh/, state)
  }
  assert.match(memberFix('unconfigured'), /PRISM_MEMBER_EVENTS_TOKEN is not set on Vercel\. Run \.\/setup\.sh/)
  assert.match(memberFix('disconnected'), /DISCORD_BOT_TOKEN in apps\/voice-worker\/\.env/)

  const voice = mask('CONNECT', 'SPEAK')
  const musicFix = (musicWorker: Platform['musicWorker']) =>
    find(evaluateReadiness({ ...input({ musicEnabled: true }, voice), platform: { ...platform, musicWorker } }), 'music').checks.find(check => check.label === 'Music Worker and Lavalink online')?.fix ?? ''
  assert.match(musicFix('stale'), /open Docker Desktop/)
  assert.match(musicFix('unconfigured'), /PRISM_SHARD_STATUS_TOKEN is not set on Vercel/)
  assert.match(musicFix('not-reported'), /docker compose up -d --build/)
  assert.match(musicFix('connecting'), /100\.x addresses need Tailscale/)
  assert.match(musicFix('connecting'), /LAVALINK_URL=http:\/\/lavalink:2333 and COMPOSE_PROFILES=lavalink/)
})

test('Message Content is optional for Starboard and an unknown Discord state is "can’t check"', () => {
  const settings = community(value => { value.starboard = { ...value.starboard, enabled: true, channelId: textChannel } })
  const optional = find(evaluateReadiness(input({ community: settings, platform: { ...platform, intents: { members: true, messageContent: false } } })), 'starboard')
  assert.equal(optional.status, 'ready')
  assert.equal(optional.checks.find(check => check.label === 'Message Content Intent')?.state, 'warn')

  const base = input({ community: settings })
  const unknown = find(evaluateReadiness({ ...base, guild: { ...base.guild, roles: [], channels: [] } }), 'starboard')
  assert.equal(unknown.status, 'cant-check')
})

test('unreadable settings mark every module as can’t check', () => {
  const result = evaluateReadiness(input({ platform: { ...platform, database: false } }))
  assert.ok(result.every(module => module.status === 'cant-check'))
})

test('Administrator on Prism passes every permission and channel check', () => {
  const settings = community(value => {
    value.chambers = { ...value.chambers, enabled: true, lobbyChannelId: lobby, categoryId: category }
    value.antiNuke = { ...value.antiNuke, enabled: true, mode: 'strip', logChannelId: textChannel }
  })
  const result = evaluateReadiness(input({ community: settings }, mask('ADMINISTRATOR')))
  assert.equal(find(result, 'chambers').status, 'ready')
  assert.equal(find(result, 'anti-nuke').status, 'ready')
})

test('repeated runs return the same result and never change the input', () => {
  const settings = community(value => { value.tickets = { ...value.tickets, enabled: true, categoryId: category, staffRoleId: lowRole } })
  const value = input({ community: settings })
  const snapshot = structuredClone(value)
  const first = evaluateReadiness(value)
  const second = evaluateReadiness(value)
  assert.deepEqual(first, second)
  assert.deepEqual(value, snapshot)
  assert.equal(find(first, 'tickets').checks.find(check => check.label === 'Ticket panel published')?.state, 'warn')
})

test('reads the Interactions endpoint and privileged intents from the Discord application', () => {
  const origin = 'https://prism.example'
  assert.equal(readInteractions({ interactions_endpoint_url: origin + '/api/discord/interactions' }, origin), 'ok')
  assert.equal(readInteractions({ interactions_endpoint_url: 'https://other.example/api/discord/interactions' }, origin), 'mismatch')
  assert.equal(readInteractions({ interactions_endpoint_url: null }, origin), 'unset')
  assert.equal(readInteractions(null, origin), 'unknown')
  assert.equal(readInteractions({ interactions_endpoint_url: origin + '/api/discord/interactions' }, null), 'unknown', 'site origin not configured')
  assert.equal(readInteractions({ interactions_endpoint_url: 'not a url' }, origin), 'mismatch')
  assert.deepEqual(readIntents({ flags: (1 << 15) | (1 << 18) }), { members: true, messageContent: true })
  assert.deepEqual(readIntents({ flags: 0 }), { members: false, messageContent: false })
  assert.deepEqual(readIntents(undefined), { members: null, messageContent: null })
})

test('Music is ready only when the Music Worker reports a verified Lavalink node and Prism can connect and speak', () => {
  const voice = mask('CONNECT', 'SPEAK')
  assert.equal(find(evaluateReadiness(input()), 'music').status, 'off')
  assert.equal(find(evaluateReadiness(input({ musicEnabled: true }, voice)), 'music').status, 'ready')
  for (const musicWorker of ['connecting', 'not-reported', 'stale', 'waiting', 'unconfigured'] as const) {
    const result = find(evaluateReadiness({ ...input({ musicEnabled: true }, voice), platform: { ...platform, musicWorker } }), 'music')
    assert.equal(result.status, 'needs-setup', musicWorker)
  }
  const silent = find(evaluateReadiness(input({ musicEnabled: true }, mask('CONNECT'))), 'music')
  assert.equal(silent.status, 'needs-setup')
  assert.equal(silent.checks.find(check => check.label === 'Prism: Speak')?.state, 'fail')
})

test('maps the gateway report to the Music Worker state', () => {
  const live = { mode: 'live' as const, checkedAt: '2026-12-05T00:00:00.000Z', shardCount: 1, shards: [] }
  assert.equal(musicWorkerState(live), 'not-reported')
  assert.equal(musicWorkerState({ ...live, music: { lavalink: 'connecting' } }), 'connecting')
  assert.equal(musicWorkerState({ ...live, music: { lavalink: 'ready' } }), 'online')
  assert.equal(musicWorkerState({ ...live, mode: 'stale' }), 'stale')
  assert.equal(musicWorkerState({ mode: 'waiting' }), 'waiting')
})

test('an open form needs a usable review channel, an approval role below Prism and a published panel', () => {
  const form = { id: 'staffapp', enabled: true, title: 'Staff', description: '', buttonLabel: 'Apply',
    questions: [{ label: 'Why?', style: 'short' as const, required: true, placeholder: '' }],
    reviewChannelId: textChannel, approveRoleId: lowRole, panelChannelId: textChannel, panelMessageId: id(50) }
  assert.equal(find(evaluateReadiness(input({ community: community(value => { value.forms = { forms: [form] } }) })), 'forms').status, 'ready')
  const high = find(evaluateReadiness(input({ community: community(value => { value.forms = { forms: [{ ...form, approveRoleId: highRole, panelMessageId: null }] } }) })), 'forms')
  assert.equal(high.status, 'needs-setup')
  assert.match(high.checks.find(check => check.state === 'fail')!.fix!, /@Moderator/)
  assert.ok(high.checks.some(check => check.state === 'warn' && /panel published/.test(check.label)))
})

test('partners, boost, TTS and live alerts say what is missing', () => {
  const partners = community(value => { value.partners = { ...value.partners, enabled: true, channelId: textChannel } })
  assert.equal(find(evaluateReadiness(input({ community: partners })), 'partners').status, 'ready')
  const noChannel = community(value => { value.partners = { ...value.partners, enabled: true, channelId: null } })
  assert.equal(find(evaluateReadiness(input({ community: noChannel })), 'partners').status, 'needs-setup')

  const tts = find(evaluateReadiness(input({ musicEnabled: true, platform: { ...platform, intents: { members: true, messageContent: false } } }, mask('CONNECT', 'SPEAK'))), 'tts-focus')
  assert.equal(tts.status, 'needs-setup')
  assert.match(tts.checks.find(check => check.state === 'fail')?.fix ?? '', /Message Content Intent/)

  const alerts = (keys: { twitch: boolean; youtube: boolean; tiktok: boolean }) => find(evaluateReadiness(input({ alerts: { counts: { twitch: 1, youtube: 2, tiktok: 0 }, keys } })), 'live-alerts')
  assert.equal(alerts({ twitch: true, youtube: true, tiktok: false }).status, 'ready', 'TikTok has no accounts, so its key is not needed')
  const missing = alerts({ twitch: false, youtube: true, tiktok: false })
  assert.equal(missing.status, 'needs-setup')
  assert.match(missing.checks.find(check => check.state === 'fail')?.fix ?? '', /TWITCH_CLIENT_ID/)
  assert.equal(find(evaluateReadiness(input({ alerts: { counts: { twitch: 0, youtube: 0, tiktok: 0 }, keys: { twitch: false, youtube: false, tiktok: false } } })), 'live-alerts').status, 'off')
})

test('Music warns when YouTube fails on the Lavalink node and fails when no music site works', () => {
  const ok = { search: 'ok' as const, plays: 2, failures: 0 }
  const music = (sources: Platform['musicSources']) => find(evaluateReadiness(input({ musicEnabled: true, platform: { ...platform, musicSources: sources } }, mask('CONNECT', 'SPEAK'))), 'music')
  assert.equal(music({ youtube: ok, soundcloud: ok }).status, 'ready')
  const youtubeDown = music({ youtube: { search: 'failing', plays: 0, failures: 0 }, soundcloud: ok })
  assert.equal(youtubeDown.checks.find(check => check.label === 'YouTube search and playback')?.state, 'warn')
  const playbackDown = music({ youtube: { search: 'ok', plays: 1, failures: 5 }, soundcloud: ok })
  assert.match(playbackDown.checks.find(check => check.label === 'YouTube search and playback')?.fix ?? '', /5 of the last 6/)
  const allDown = music({ youtube: { search: 'failing', plays: 0, failures: 0 }, soundcloud: { search: 'failing', plays: 0, failures: 0 } })
  assert.equal(allDown.status, 'needs-setup')
  const soundcloudDown = music({ youtube: ok, soundcloud: { search: 'failing', plays: 0, failures: 0 } })
  assert.match(soundcloudDown.checks.find(check => check.label === 'SoundCloud search and playback')?.fix ?? '', /Soundy/)
})

test('privileged intents warn ahead of Discord’s 10,000-user review', () => {
  const check = (reach: number) => find(evaluateReadiness(input({ musicEnabled: true, platform: { ...platform, reach } })), 'tts-focus')
    .checks.find(item => item.label === 'Message Content Intent')
  assert.equal(check(500)?.state, 'pass')
  assert.equal(check(9_000)?.state, 'warn')
  assert.match(check(9_000)?.fix ?? '', /docs\/discord-intents\.md/)
})

test('TTS warns on the unofficial voice and on repeated Cloud fallbacks', () => {
  assert.equal(ttsVoiceCheck({ voice: 'translate', cloud: 0, fallback: 0 }).state, 'warn')
  assert.equal(ttsVoiceCheck({ voice: 'cloud', cloud: 10, fallback: 1 }).state, 'pass')
  assert.match(ttsVoiceCheck({ voice: 'cloud', cloud: 1, fallback: 5 }).fix ?? '', /fell back/)
  const tts = find(evaluateReadiness(input({ musicEnabled: true, platform: { ...platform, ttsVoice: { voice: 'translate', cloud: 0, fallback: 0 } } })), 'tts-focus')
  assert.ok(tts?.checks.some(check => check.label === 'Licensed TTS voice' && check.state === 'warn'))
})

test('timed jobs pass on the database scheduler or the Member Worker, and warn when only GitHub is left', () => {
  const settings = community(value => { value.reminders = { ...value.reminders, enabled: true } })
  const timed = (over: Partial<Platform>) => {
    const result = evaluateReadiness(input({ community: settings, platform: { ...platform, ...over } }))
    const check = find(result, 'scheduled').checks.find(item => item.label.startsWith('Timed jobs'))!
    const giveaway = find(result, 'giveaways').checks.at(-1)!
    return { check, giveaway }
  }
  assert.equal(timed({ scheduler: 'running', memberWorker: 'stale' }).check.label, 'Timed jobs every minute (database scheduler)')
  assert.equal(timed({ scheduler: 'running', memberWorker: 'stale' }).giveaway.state, 'pass')
  assert.equal(timed({ scheduler: 'stale', memberWorker: 'online' }).check.label, 'Timed jobs every minute (Member Worker)')

  const stale = timed({ scheduler: 'stale', memberWorker: 'stale' })
  assert.equal(stale.check.state, 'warn')
  assert.match(stale.check.fix!, /prism-community-tick/)
  assert.equal(stale.giveaway.label, 'Automatic giveaway draws')
  assert.match(stale.giveaway.fix!, /end giveaways manually/)
  // Older callers that never read the scheduler, and a database without the migration, ask for a redeploy.
  assert.match(timed({ memberWorker: 'stale' }).check.fix!, /newest migration/)
  assert.match(timed({ scheduler: 'missing', memberWorker: 'stale' }).check.fix!, /newest migration/)
  assert.equal(timed({ scheduler: 'unavailable', memberWorker: 'stale' }).check.state, 'unknown')
})

test('Music needs setup when the online worker cannot read music requests, with the fix for the error', () => {
  const voice = mask('CONNECT', 'SPEAK')
  const music = (musicQueue: Platform['musicQueue'], musicWorker: Platform['musicWorker'] = 'online') =>
    find(evaluateReadiness({ ...input({ musicEnabled: true }, voice), platform: { ...platform, musicWorker, musicQueue } }), 'music')
  assert.equal(music({ state: 'ok' }).status, 'ready')
  assert.equal(music(undefined).status, 'ready', 'older workers report no queue')
  const wrongPassword = music({ state: 'failing', code: '28P01' })
  assert.equal(wrongPassword.status, 'needs-setup')
  assert.match(wrongPassword.checks.find(check => check.label === 'Music requests reach the Music Worker')?.fix ?? '', /can't sign in to the database with PRISM_MUSIC_DATABASE_URL.*\.\/music-database-login\.sh/)
  assert.equal(music({ state: 'failing' }, 'stale').checks.some(check => check.label === 'Music requests reach the Music Worker'), false, 'offline is reported once, by the worker check')
  const tts = find(evaluateReadiness({ ...input({ musicEnabled: true }, voice), platform: { ...platform, musicQueue: { state: 'failing', code: '28P01' } } }), 'tts-focus')
  assert.equal(tts.status, 'needs-setup')
  assert.match(musicQueueCheck({ state: 'failing', code: 'ENOTFOUND' }).fix!, /Session pooler/)
  assert.match(musicQueueCheck({ state: 'failing', code: 'XX000' }).fix!, /music-database-login\.sh/)
  assert.match(musicQueueCheck({ state: 'failing', code: 'QUERY_TIMEOUT' }).fix!, /\(QUERY_TIMEOUT\).*docker compose logs/)
})

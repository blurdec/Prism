'use client'

import { useState, type FormEvent } from 'react'
import { communityLimits, type LevelCard, type LevelSettings } from '@/lib/community/settings'
import { fillLevelText, spectrumBar, xpForLevel } from '@/lib/community/levels'
import { Checklist, LoadState, Notice, NumberField, SelectField, Toggle, channelLabel, errorText, roleOptions, send, useDashboardData, type PickerChannel, type PickerRole, type Result, EmptyState, ColorField, TextField } from './form-kit'

type Pair = { you: boolean; prism: boolean }
type Loaded = {
  settings: LevelSettings; databaseAvailable: boolean; roles: PickerRole[]; channels: PickerChannel[]; permissions: { manageRoles: Pair }
  board: { top: { rank: number; level: number; xp: string }[]; members: number; totalXp: string; activeThisWeek: number; voiceXp: string } | null
  published: boolean; relayConfigured: boolean
}

const endpoint = '/api/dashboard/levels'
const number = new Intl.NumberFormat('en')

export function LevelsPanel({ guildId }: { guildId: string }) {
  const [reload, setReload] = useState(0)
  const { data, setData, error } = useDashboardData<Loaded>(`${endpoint}?guildId=${encodeURIComponent(guildId)}`, reload)
  const [draft, setDraft] = useState<LevelSettings | null>(null)
  const [busy, setBusy] = useState(false)
  const [result, setResult] = useState<Result>(null)

  if (!data) return <LoadState error={error} retry={() => setReload(value => value + 1)} />
  const settings = draft ?? data.settings
  const update = (value: Partial<LevelSettings>) => { setResult(null); setDraft({ ...settings, ...value }) }
  const textChannels = data.channels.filter(channel => channel.type === 0 || channel.type === 5)

  async function save(event: FormEvent) {
    event.preventDefault()
    if (busy || !data) return
    setBusy(true)
    setResult(null)
    try {
      const body = await send<{ settings: LevelSettings; notice: string | null }>(endpoint, 'PATCH', guildId, { module: 'levels', settings })
      setData({ ...data, settings: body.settings })
      setDraft(null)
      setResult(body.notice ? { tone: 'warn', text: 'Saved, with a warning: ' + body.notice } : { tone: 'ok', text: 'Saved. Prism uses the new settings from now on.' })
    } catch (cause) {
      setResult({ tone: 'error', text: errorText(cause, 'Could not confirm the save. Refresh before retrying.') })
    } finally {
      setBusy(false)
    }
  }

  const rolesBlocked = settings.rewards.length > 0 && !(data.permissions.manageRoles.you && data.permissions.manageRoles.prism)
  const notes = [
    !data.relayConfigured && 'The Member Worker relay is not configured, so chat and voice activity cannot earn Light yet. See the Member Worker setup guide.',
    !data.databaseAvailable && 'The levels database is unavailable. Changes cannot be saved right now.',
    rolesBlocked && 'Your account and Prism both need Manage Roles to give reward roles.',
  ].filter(Boolean) as string[]

  return <div className="min-w-0 space-y-6">
    {notes.map(note => <Notice key={note} tone="warn">{note}</Notice>)}
    <form onSubmit={save} className="grid max-w-2xl gap-4">
      <Toggle label="Members earn Light (XP) for chatting" checked={settings.enabled} onChange={enabled => update({ enabled })}
        hint="One reward per member per cooldown, checked again in the database. Turning this on also adds a /rank command to the server." />
      <div className="grid gap-4 sm:grid-cols-2">
        <NumberField label="Light per message, from" value={settings.minXp} range={communityLimits.xp} onChange={minXp => update({ minXp })} />
        <NumberField label="to" value={settings.maxXp} range={communityLimits.xp} onChange={maxXp => update({ maxXp })} />
      </div>
      <NumberField label="Cooldown" value={settings.cooldownSeconds} range={communityLimits.cooldownSeconds} suffix="seconds" hint="A member earns Light at most once per cooldown, so spamming doesn’t help." onChange={cooldownSeconds => update({ cooldownSeconds })} />
      <Toggle label="Award Light for voice participation" checked={settings.voiceEnabled}
        onChange={voiceEnabled => update({ voiceEnabled })}
        hint="Members earn Light for each full minute in a regular voice channel with at least two unmuted, undeafened people. AFK rooms, stage channels and bots do not count." />
      {settings.voiceEnabled && <NumberField label="Light per voice minute" value={settings.voiceXpPerMinute} range={communityLimits.voiceXp}
        onChange={voiceXpPerMinute => update({ voiceXpPerMinute })} />}
      <Toggle label="Announce level-ups" checked={settings.announce} onChange={announce => update({ announce })} />
      {settings.announce && <SelectField label="Announcement channel" value={settings.announceChannelId} empty="The channel where the member reached the level" hint="Choose a text channel to announce level-ups earned in voice."
        onChange={announceChannelId => update({ announceChannelId })} options={textChannels.map(channel => ({ id: channel.id, label: channelLabel(channel) }))} />}
      {settings.announce && <LevelCardEditor card={settings.card} onChange={card => update({ card: { ...settings.card, ...card } })} />}

      <fieldset className="grid gap-2"><legend className="text-sm font-medium">Reward roles <span className="muted font-normal">({settings.rewards.length}/{communityLimits.rewards})</span></legend>
        {settings.rewards.map((reward, index) => <div key={index} className="grid gap-2 rounded-lg border border-white/10 p-3 sm:grid-cols-[8rem_1fr_auto] sm:items-end">
          <NumberField label="Level" value={reward.level} range={communityLimits.rewardLevel}
            onChange={level => update({ rewards: settings.rewards.map((item, position) => position === index ? { ...item, level } : item) })} />
          <SelectField label="Role" value={reward.roleId} empty="Choose a role" options={roleOptions(data.roles, true)}
            onChange={roleId => roleId && update({ rewards: settings.rewards.map((item, position) => position === index ? { ...item, roleId } : item) })} />
          <button type="button" className="button min-h-11" onClick={() => update({ rewards: settings.rewards.filter((_, position) => position !== index) })}>Remove</button>
        </div>)}
        {settings.rewards.length < communityLimits.rewards && <button type="button" className="button min-h-11 w-fit" onClick={() => {
          const role = data.roles.find(item => !item.assignIssue && !settings.rewards.some(reward => reward.roleId === item.id))
          if (role) update({ rewards: [...settings.rewards, { level: (settings.rewards.at(-1)?.level ?? 0) + 5, roleId: role.id }] })
          else setResult({ tone: 'warn', text: 'No role is available for Prism to give. Move Prism’s role above the reward role first.' })
        }}>Add reward</button>}
        <Toggle label="Keep earlier reward roles" checked={settings.keepRewards} onChange={keepRewards => update({ keepRewards })}
          hint="Off: members keep only the highest reward they have reached." />
      </fieldset>

      <Checklist legend="Channels that never earn Light" items={data.channels.map(channel => ({ id: channel.id, label: channelLabel(channel) }))}
        selected={settings.ignoredChannelIds} limit={communityLimits.ignored} onChange={ignoredChannelIds => update({ ignoredChannelIds })} />
      <Checklist legend="Roles that never earn Light" items={data.roles.map(role => ({ id: role.id, label: role.name }))}
        selected={settings.ignoredRoleIds} limit={communityLimits.ignored} onChange={ignoredRoleIds => update({ ignoredRoleIds })} />
      <p className="muted text-xs">Level 1 needs {number.format(xpForLevel(1))} Light, level 10 needs {number.format(xpForLevel(10))}, and level 50 needs {number.format(xpForLevel(50))}.</p>
      {result && <Notice tone={result.tone}>{result.text}</Notice>}
      <button type="submit" className="button button-primary min-h-11 w-fit" disabled={busy || !data.databaseAvailable}>{busy ? 'Saving…' : 'Save'}</button>
    </form>

    <section className="grid gap-3" aria-labelledby="light-board">
      <h3 id="light-board" className="text-base font-semibold">Leaderboard</h3>
      <p className="muted text-sm">Ranks show level and Light only, without names or IDs, the same way as the public leaderboard.
        {data.published ? ' This server is listed on the public leaderboard.' : ' This server is not listed on the public leaderboard.'}</p>
      {!data.board ? <Notice tone="warn">The leaderboard is unavailable right now.</Notice> : data.board.members === 0 ? <EmptyState title="No Light earned yet" reason="No member has earned Light in this server so far." action="Light comes from chatting and voice once the Member Worker is running. Check back after members have been active." /> : <>
        <dl className="grid grid-cols-2 gap-2 text-sm sm:grid-cols-4">
          {[['Members ranked', data.board.members], ['Active this week', data.board.activeThisWeek], ['Total Light', Number(data.board.totalXp)], ['Light from voice', Number(data.board.voiceXp)]].map(([label, value]) =>
            <div key={label} className="rounded-lg border border-white/10 p-3"><dt className="muted text-xs">{label}</dt><dd className="text-lg font-semibold">{number.format(Number(value))}</dd></div>)}
        </dl>
        <ol className="divide-y divide-white/10 rounded-lg border border-white/10">
          {data.board.top.map(row => <li key={row.rank} className="flex justify-between gap-2 px-3 py-2 text-sm">
            <span>#{row.rank}</span><span>Level {row.level}</span><span className="muted">{number.format(Number(row.xp))} Light</span>
          </li>)}
        </ol>
      </>}
    </section>
  </div>
}

/** The level-up message: a decorated card (title, text, spectrum bar, avatar, banner) or one line of text. */
function LevelCardEditor({ card, onChange }: { card: LevelCard; onChange: (card: Partial<LevelCard>) => void }) {
  const sample = { userId: '0', name: 'Nina', level: 5, xp: xpForLevel(5) + Math.round((xpForLevel(6) - xpForLevel(5)) * 0.6), server: 'Prism Lounge', avatar: null, rewardRoleIds: [] }
  const show = (text: string) => fillLevelText(text, sample).replaceAll('<@0>', '@Nina')
  return <fieldset className="grid gap-3 rounded-xl border border-white/10 p-4">
    <legend className="px-1 text-sm font-semibold">Level-up message · ข้อความเลเวลอัป</legend>
    <div className="grid grid-cols-2 gap-1 rounded-lg border border-white/10 p-1 text-sm" role="radiogroup" aria-label="Style">
      {(['card', 'text'] as const).map(style => <button key={style} type="button" role="radio" aria-checked={card.style === style}
        className={'rounded-md px-3 py-2 ' + (card.style === style ? 'bg-white/10 font-semibold' : 'muted hover:bg-white/5')}
        onClick={() => onChange({ style })}>{style === 'card' ? 'การ์ดตกแต่ง · Card' : 'ข้อความบรรทัดเดียว · Text'}</button>)}
    </div>
    {card.style === 'card' && <TextField label="Title (optional)" example="✨ เลเวลอัป!" value={card.title} max={communityLimits.levelTitle} required={false} onChange={title => onChange({ title })} />}
    <TextField label="Message" value={card.message} max={communityLimits.levelMessage} multiline rows={3} onChange={message => onChange({ message })}
      hint="{member} mention · {name} name · {level} new level · {xp} total XP · {server} server name" />
    {card.style === 'card' && <>
      <ColorField label="Accent colour" value={card.color} onChange={color => onChange({ color })} />
      <TextField label="Banner image URL (optional)" example="https://example.com/level-up.gif" value={card.image} max={500} required={false} onChange={image => onChange({ image })} />
      <Toggle label="Show the member’s avatar" checked={card.showAvatar} onChange={showAvatar => onChange({ showAvatar })} />
      <Toggle label="Show the spectrum progress bar to the next level" checked={card.showProgress} onChange={showProgress => onChange({ showProgress })} />
    </>}
    <div className="rounded-lg bg-[#191925] p-3" aria-label="Preview">
      <p className="mb-2 text-sm font-semibold text-indigo-200">Prism <span className="muted text-xs font-normal">· ตัวอย่าง</span></p>
      {card.style === 'text' ? <p className="whitespace-pre-wrap wrap-anywhere text-sm">{show(card.message)}</p>
        : <div className="space-y-2 rounded-lg border-l-4 bg-black/25 p-3" style={{ borderColor: card.color }}>
          <div className="flex items-start gap-3">
            <div className="min-w-0 flex-1 space-y-1">
              {card.title && <p className="wrap-anywhere text-lg font-bold">{show(card.title)}</p>}
              <p className="whitespace-pre-wrap wrap-anywhere text-sm">{show(card.message).replaceAll('**', '')}</p>
              {card.showProgress && <><p className="text-sm tracking-tight">{spectrumBar(sample.xp, sample.level)}</p>
                <p className="muted text-xs">{sample.xp.toLocaleString('en')} / {xpForLevel(6).toLocaleString('en')} XP ถึงเลเวล 6</p></>}
            </div>
            {card.showAvatar && <span aria-hidden className="grid size-12 shrink-0 place-items-center rounded-full bg-gradient-to-br from-pink-300 to-indigo-400 text-lg font-bold text-zinc-900">N</span>}
          </div>
          {/* eslint-disable-next-line @next/next/no-img-element -- any https picture the admin typed */}
          {/^https:\/\/\S+$/i.test(card.image) && <img src={card.image} alt="" referrerPolicy="no-referrer" className="max-h-56 w-full rounded object-cover" />}
          <p className="muted text-xs">✦ Light · {sample.server}</p>
        </div>}
    </div>
  </fieldset>
}

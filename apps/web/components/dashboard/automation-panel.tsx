'use client'

import { useState, type FormEvent } from 'react'
import { commandAccessLimit, communityLimits, commandNamePattern, reservedCommandNames, triggerMatches, type Autoresponder, type CustomCommand } from '@/lib/community/settings'
import { moveItem, simulateAutoresponders } from '@/lib/community/automation-flow'
import { Checklist, LoadState, Notice, NumberField, SelectField, TextField, Toggle, channelLabel, errorText, roleOptions, send, useDashboardData, type PickerChannel, type PickerRole, type Result, EmptyState } from './form-kit'

export type AutomationView = 'custom-commands' | 'autoresponders'
type Pair = { you: boolean; prism: boolean }
type Loaded = {
  customCommands: CustomCommand[]; autoresponders: Autoresponder[]; databaseAvailable: boolean
  roles: PickerRole[]; channels: PickerChannel[]; permissions: { manageRoles: Pair }; relayConfigured: boolean
}

const endpoint = '/api/dashboard/automation'
const matchLabels = { exact: 'Is exactly', contains: 'Contains', starts: 'Starts with', ends: 'Ends with' } as const
const ruleId = () => Array.from(crypto.getRandomValues(new Uint8Array(8)), byte => 'abcdefghijklmnopqrstuvwxyz0123456789'[byte % 36]).join('')

export function AutomationPanel({ guildId, view }: { guildId: string; view: AutomationView }) {
  const [reload, setReload] = useState(0)
  const { data, setData, error } = useDashboardData<Loaded>(`${endpoint}?guildId=${encodeURIComponent(guildId)}`, reload)
  const [commands, setCommands] = useState<CustomCommand[] | null>(null)
  const [rules, setRules] = useState<Autoresponder[] | null>(null)
  const [busy, setBusy] = useState(false)
  const [result, setResult] = useState<Result>(null)
  const [testText, setTestText] = useState('')
  const [testChannel, setTestChannel] = useState<string | null>(null)

  if (!data) return <LoadState error={error} retry={() => setReload(value => value + 1)} />
  const commandList = commands ?? data.customCommands
  const commandChannels = data.channels.filter(channel => [0, 2, 5, 13].includes(channel.type))
    .map(channel => ({ id: channel.id, label: channelLabel(channel) }))
  const commandRoles = roleOptions(data.roles)
  const ruleList = rules ?? data.autoresponders
  // replace: swap in the whole command (used to drop the picture and its colour together).
  const editCommand = (index: number, value: Partial<CustomCommand>, replace = false) => { setResult(null); setCommands(commandList.map((item, position) => position === index ? (replace ? value as CustomCommand : { ...item, ...value }) : item)) }
  const editRule = (index: number, value: Partial<Autoresponder>) => { setResult(null); setRules(ruleList.map((item, position) => position === index ? { ...item, ...value } : item)) }

  async function save(event: FormEvent) {
    event.preventDefault()
    if (busy || !data) return
    const key = view === 'custom-commands' ? 'customCommands' : 'autoresponders'
    const settings = view === 'custom-commands' ? commandList : ruleList
    setBusy(true)
    setResult(null)
    try {
      const body = await send<{ settings: never; notice: string | null }>(endpoint, 'PATCH', guildId, { module: key, settings })
      setData({ ...data, [key]: body.settings })
      if (view === 'custom-commands') setCommands(null)
      else setRules(null)
      setResult(body.notice ? { tone: 'warn', text: 'Saved, with a warning: ' + body.notice } : { tone: 'ok', text: 'Saved. Prism uses the new settings from now on.' })
    } catch (cause) {
      setResult({ tone: 'error', text: errorText(cause, 'Could not confirm the save. Refresh before retrying.') })
    } finally {
      setBusy(false)
    }
  }

  const usesRoles = (view === 'custom-commands' ? commandList : ruleList).some(item => item.roleId)
  const notes = [
    !data.databaseAvailable && 'The settings database is unavailable. Changes cannot be saved right now.',
    usesRoles && !(data.permissions.manageRoles.you && data.permissions.manageRoles.prism) && 'Your account and Prism both need Manage Roles to give roles.',
    view === 'autoresponders' && !data.relayConfigured && 'The Member Worker relay is not configured, so Prism cannot see messages yet.',
    view === 'autoresponders' && 'Autoresponders read message text, so they only reply once the Prism team has turned on message reading for the bot. If a trigger never fires, contact the Prism team.',
  ].filter(Boolean) as string[]
  const footer = <>
    {result && <Notice tone={result.tone}>{result.text}</Notice>}
    <button type="submit" className="button button-primary min-h-11 w-fit" disabled={busy || !data.databaseAvailable}>{busy ? 'Saving…' : 'Save'}</button>
  </>

  if (view === 'custom-commands') return <form onSubmit={save} className="grid min-w-0 max-w-2xl gap-4">
    {notes.map(note => <Notice key={note} tone="warn">{note}</Notice>)}
    <p className="text-sm">Each command becomes a slash command in this server. Saving updates Discord, and removed commands disappear from the server.</p>
    {commandList.length === 0 && <EmptyState title="No custom commands yet" reason="You haven’t made a slash command for this server." action="Add one below, give it a name such as rules, then save." />}
    {commandList.map((command, index) => {
      const nameProblem = !commandNamePattern.test(command.name) ? 'Use 1–32 lowercase letters, numbers, - or _.'
        : reservedCommandNames.includes(command.name) ? 'Prism already uses this name.'
          : commandList.some((item, position) => position !== index && item.name === command.name) ? 'Another command has this name.' : null
      const access = command.access ?? { channels: [], roles: [] }
      const includeUnavailable = (options: { id: string; label: string }[], selected: string[]) => [
        ...options, ...selected.filter(id => !options.some(option => option.id === id)).map(id => ({ id, label: 'Unavailable (' + id + ')' })),
      ]
      return <fieldset key={index} className="grid gap-3 rounded-xl border border-white/10 p-4">
        <legend className="px-1 text-sm font-medium">/{command.name || 'command'}</legend>
        <TextField label="Name" example="rules" value={command.name} max={communityLimits.commandName} onChange={name => editCommand(index, { name: name.toLowerCase() })} hint={nameProblem ?? 'Members type /name. Lowercase letters, numbers, - or _, no spaces.'} />
        <TextField label="Description" example="Show the server rules" hint="Shown under the command in Discord’s / menu." value={command.description} max={communityLimits.commandDescription} onChange={description => editCommand(index, { description })} />
        <TextField label="Reply" example="Read #rules before posting. Be kind!" value={command.response} max={communityLimits.response} multiline onChange={response => editCommand(index, { response })} hint="Mentions in the reply never ping anyone." />
        <TextField label="Picture URL (optional)" example="https://example.com/payment-qr.png" value={command.image ?? ''} max={500} required={false}
          hint="Shows the reply as an embed with this picture, for example a payment QR code. Use an https link."
          onChange={image => { const { image: _image, color, ...rest } = command; void _image; editCommand(index, image ? { ...rest, image, color: color ?? '#f9a8d4' } : rest, true) }} />
        {command.image && <label className="flex items-center gap-3 text-sm">Embed colour
          <input type="color" value={command.color ?? '#f9a8d4'} onChange={event => editCommand(index, { color: event.target.value })} />
        </label>}
        <Toggle label="Only the member who used it sees the reply" checked={command.private} onChange={value => editCommand(index, { private: value })} />
        <SelectField label="Also give a role (optional)" value={command.roleId} empty="No role" options={roleOptions(data.roles, true)} onChange={roleId => editCommand(index, { roleId })} />
        <details className="space-y-3 rounded-lg border border-white/10 p-3">
          <summary className="cursor-pointer text-sm font-medium">Command access{access.channels.length + access.roles.length ? ' · Restricted' : ''}</summary>
          <p className="muted text-xs">Leave a list empty to allow all. When both lists are set, the member needs an allowed role and must use the command in a selected channel. Threads are separate channels.</p>
          <Checklist legend="Allowed channels" items={includeUnavailable(commandChannels, access.channels)}
            selected={access.channels} limit={commandAccessLimit} onChange={channels => editCommand(index, { access: { ...access, channels } })} />
          <Checklist legend="Allowed roles" items={includeUnavailable(commandRoles, access.roles)}
            selected={access.roles} limit={commandAccessLimit} onChange={roles => editCommand(index, { access: { ...access, roles } })} />
        </details>
        <button type="button" className="button min-h-11 w-fit" onClick={() => { setResult(null); setCommands(commandList.filter((_, position) => position !== index)) }}>Remove command</button>
      </fieldset>
    })}
    {commandList.length < communityLimits.commands && <button type="button" className="button min-h-11 w-fit"
      onClick={() => { setResult(null); setCommands([...commandList, { name: '', description: '', response: '', private: false, roleId: null }]) }}>Add command</button>}
    <p className="muted text-xs">Up to {communityLimits.commands} commands, {communityLimits.response} characters per reply.</p>
    {footer}
  </form>

  return <form onSubmit={save} className="grid min-w-0 max-w-2xl gap-4">
    {notes.map(note => <Notice key={note} tone="warn">{note}</Notice>)}
    {ruleList.length === 0 && <EmptyState title="No autoresponders yet" reason="Prism isn’t watching for any phrases in this server." action="Add one below with a trigger phrase and a reply, then save." />}
    <p className="text-sm">Each automation runs top to bottom: <strong>When</strong> a message matches, <strong>Only if</strong> the automation is on, the channel and member’s roles fit its conditions and the cooldown has passed, <strong>Then</strong> Prism replies and/or gives a role. The first matching automation wins, so order matters.</p>
    {ruleList.map((rule, index) => <fieldset key={rule.id} className="grid gap-3 rounded-xl border border-white/10 p-4">
      <legend className="px-1 text-sm font-medium">{index + 1}. {rule.trigger || 'New automation'}{rule.enabled ? '' : ' (off)'}</legend>
      <Toggle label="Automation is on" checked={rule.enabled} onChange={enabled => editRule(index, { enabled })} hint="Turn off to keep the rule without running it." />
      <ol className="grid gap-3" aria-label="Automation steps">
      <li className="grid gap-3 rounded-lg border border-white/10 p-3">
      <p className="text-xs font-semibold uppercase tracking-wide text-indigo-200">When</p>
      <div className="grid gap-3 sm:grid-cols-[10rem_1fr]">
        <label className="grid gap-1 text-sm font-medium">When a message
          <select className="field min-h-11 w-full" value={rule.match} onChange={change => editRule(index, { match: change.target.value as Autoresponder['match'] })}>
            {triggerMatches.map(match => <option key={match} value={match}>{matchLabels[match]}</option>)}
          </select>
        </label>
        <TextField label="Trigger" example="how do i join" value={rule.trigger} max={communityLimits.trigger} onChange={trigger => editRule(index, { trigger })} hint="Compared with the whole message using the rule on the left. Not case-sensitive; spaces at the ends are ignored." />
      </div>
      </li>
      <li className="grid gap-3 rounded-lg border border-white/10 p-3">
      <p className="text-xs font-semibold uppercase tracking-wide text-indigo-200">Only if</p>
      <Checklist legend="Only in these channels (none selected means every channel)" items={data.channels.filter(channel => channel.type !== 2 && channel.type !== 13).map(channel => ({ id: channel.id, label: channelLabel(channel) }))}
        selected={rule.channelIds} limit={communityLimits.triggerChannels} onChange={channelIds => editRule(index, { channelIds })} />
      <details className="grid gap-3" open={!!(rule.ignoredChannelIds.length || rule.requiredRoleIds.length || rule.ignoredRoleIds.length)}>
        <summary className="min-h-11 cursor-pointer py-2 text-sm font-medium">More conditions: ignored channels and roles</summary>
        <div className="grid gap-3 pt-2">
          <Checklist legend="Never in these channels" items={data.channels.filter(channel => channel.type !== 2 && channel.type !== 13).map(channel => ({ id: channel.id, label: channelLabel(channel) }))}
            selected={rule.ignoredChannelIds} limit={communityLimits.triggerChannels} onChange={ignoredChannelIds => editRule(index, { ignoredChannelIds })} />
          <Checklist legend="Only for members with one of these roles (none selected means everyone)" items={data.roles.filter(role => !role.managed).map(role => ({ id: role.id, label: '@' + role.name }))}
            selected={rule.requiredRoleIds} limit={communityLimits.triggerRoles} onChange={requiredRoleIds => editRule(index, { requiredRoleIds })} />
          <Checklist legend="Never for members with these roles" items={data.roles.filter(role => !role.managed).map(role => ({ id: role.id, label: '@' + role.name }))}
            selected={rule.ignoredRoleIds} limit={communityLimits.triggerRoles} onChange={ignoredRoleIds => editRule(index, { ignoredRoleIds })} />
          <p className="muted text-xs">Ignored channels and roles always win. The message tester below checks text and channels only, because roles belong to a real member.</p>
        </div>
      </details>
      <NumberField label="Cooldown per channel" value={rule.cooldownSeconds} range={communityLimits.triggerCooldown} suffix="seconds" hint="Wait this long before replying again in the same channel. 0 replies every time." onChange={cooldownSeconds => editRule(index, { cooldownSeconds })} />
      </li>
      <li className="grid gap-3 rounded-lg border border-white/10 p-3">
      <p className="text-xs font-semibold uppercase tracking-wide text-indigo-200">Then</p>
      <TextField label="Reply (optional if a role is given)" example="Open #join-here and press the Join button." value={rule.response} max={communityLimits.response} multiline required={!rule.roleId} onChange={response => editRule(index, { response })} />
      <label className="grid gap-1 text-sm font-medium">Reply style
        <select className="field min-h-11 w-full sm:w-60" value={rule.replyStyle} onChange={change => editRule(index, { replyStyle: change.target.value as Autoresponder['replyStyle'] })}>
          <option value="text">Plain message</option>
          <option value="embed">Embed (card with title and color)</option>
        </select>
      </label>
      {rule.replyStyle === 'embed' && <div className="grid gap-3 rounded-lg border border-white/10 p-3">
        <TextField label="Embed title (optional)" example="How to join" value={rule.embedTitle} max={communityLimits.embedTitle} required={false} onChange={embedTitle => editRule(index, { embedTitle })} />
        <label className="flex min-h-11 items-center gap-3 text-sm">Accent color
          <input type="color" value={rule.embedColor} onChange={event => editRule(index, { embedColor: event.target.value })} />
        </label>
        <p className="muted text-xs">The reply above becomes the embed text. With no reply, Prism only gives the role.</p>
      </div>}
      <SelectField label="Give a role (optional)" value={rule.roleId} empty="No role" options={roleOptions(data.roles, true)} onChange={roleId => editRule(index, { roleId })} />
      </li>
      </ol>
      <div className="flex flex-wrap gap-2">
        <button type="button" className="button min-h-11" disabled={index === 0} onClick={() => { setResult(null); setRules(moveItem(ruleList, index, index - 1)) }}>Move up</button>
        <button type="button" className="button min-h-11" disabled={index === ruleList.length - 1} onClick={() => { setResult(null); setRules(moveItem(ruleList, index, index + 1)) }}>Move down</button>
        <button type="button" className="button min-h-11" onClick={() => { setResult(null); setRules(ruleList.filter((_, position) => position !== index)) }}>Remove automation</button>
      </div>
    </fieldset>)}
    {ruleList.length > 0 && <section className="grid gap-3 rounded-xl border border-white/10 p-4" aria-labelledby="automation-test">
      <h3 id="automation-test" className="text-sm font-semibold">Test a message</h3>
      <p className="muted text-xs">Checks the automations above, including unsaved changes, the same way the Member Worker does. Nothing is sent to Discord. Cooldowns are not simulated.</p>
      <TextField label="Message" example="how do I join?" value={testText} max={2000} required={false} onChange={setTestText} />
      <SelectField label="Channel" value={testChannel} empty="Any channel (ignores channel limits)" onChange={setTestChannel}
        options={data.channels.filter(channel => channel.type !== 2 && channel.type !== 13 && channel.type !== 4).map(channel => ({ id: channel.id, label: channelLabel(channel) }))} />
      {testText.trim() && (() => {
        const hit = simulateAutoresponders(testChannel ? ruleList : ruleList.map(rule => ({ ...rule, channelIds: [] })), testText, testChannel)
        if (!hit) return <Notice>No automation runs for this message.</Notice>
        const role = hit.rule.roleId ? data.roles.find(item => item.id === hit.rule.roleId)?.name ?? hit.rule.roleId : null
        return <Notice tone="ok">Automation {hit.index + 1} (“{hit.rule.trigger}”) runs{hit.rule.response ? ' and replies' : ''}{role ? `, giving the role ${role}` : ''}.
          {hit.shadowed.length ? ` Automation ${hit.shadowed.map(index => index + 1).join(', ')} also match${hit.shadowed.length === 1 ? 'es' : ''} but will not run.` : ''}</Notice>
      })()}
    </section>}
    {ruleList.length < communityLimits.autoresponders && <button type="button" className="button min-h-11 w-fit"
      onClick={() => { setResult(null); setRules([...ruleList, { id: ruleId(), trigger: '', match: 'contains', response: '', roleId: null, cooldownSeconds: 30, channelIds: [], enabled: true, ignoredChannelIds: [], requiredRoleIds: [], ignoredRoleIds: [], replyStyle: 'text', embedTitle: '', embedColor: '#a78bfa' }]) }}>Add automation</button>}
    <p className="muted text-xs">Up to {communityLimits.autoresponders} autoresponders, {communityLimits.response} characters per reply. Replies never ping anyone.</p>
    {footer}
  </form>
}

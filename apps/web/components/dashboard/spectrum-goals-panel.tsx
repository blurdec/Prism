'use client'

import { useState, type FormEvent } from 'react'
import { goalMetricInfo, goalMetrics, spectrumInfo, spectrumKinds, type GoalMetric, type SpectrumKind } from '@/lib/community/activity'
import { ChannelPicker, dateFormat, errorText, LoadState, Notice, NumberField, roleOptions, SelectField, send, TextField, Toggle, useDashboardData, type PickerChannel, type PickerRole, type Result } from './form-kit'

const endpoint = '/api/dashboard/spectrum-goals'

type Goal = { id: string; title: string; metric: GoalMetric; target: number; channelId: string; rewardShards: number; rewardRoleId: string | null
  repeatWeekly: boolean; periodEnd: string; progress: number; completedAt: string | null; lastError: string | null }
type Loaded = {
  spectrum: { enabled: boolean; roles: Partial<Record<SpectrumKind, string>>; lastError: string | null }
  goals: Goal[]; goalLimit: number; roles: PickerRole[]; channels: PickerChannel[]; manageRoles: { you: boolean; prism: boolean }
}
const blankGoal = { title: '', metric: 'voice' as GoalMetric, target: 600, channelId: '', rewardShards: 100, rewardRoleId: null as string | null, repeatWeekly: true, days: 7 }
const hex = (color: number) => '#' + color.toString(16).padStart(6, '0')

export function SpectrumGoalsPanel({ guildId }: { guildId: string }) {
  const [reload, setReload] = useState(0)
  const [spectrumDraft, setSpectrumDraft] = useState<Loaded['spectrum'] | null>(null)
  const [goal, setGoal] = useState(blankGoal)
  const [result, setResult] = useState<Result>(null)
  const [busy, setBusy] = useState(false)
  const { data, error } = useDashboardData<Loaded>(endpoint + '?' + new URLSearchParams({ guildId }), reload)
  const refresh = () => setReload(value => value + 1)
  if (!data || error) return <LoadState error={error} retry={refresh} />

  const spectrum = spectrumDraft ?? data.spectrum
  const roles = roleOptions(data.roles, true)
  async function run(changes: unknown, done: string, after?: () => void) {
    if (busy) return
    setBusy(true)
    setResult(null)
    try {
      await send(endpoint, 'POST', guildId, changes)
      setResult({ tone: 'ok', text: done })
      after?.()
      refresh()
    } catch (cause) {
      setResult({ tone: 'error', text: errorText(cause, 'Could not save. Try again.') })
    } finally {
      setBusy(false)
    }
  }
  const saveSpectrum = (event: FormEvent) => { event.preventDefault(); void run({ action: 'spectrum', settings: { enabled: spectrum.enabled, roles: spectrum.roles } }, 'Spectrum roles saved. Prism updates them within a few minutes, then once a day.', () => setSpectrumDraft(null)) }
  const addGoal = (event: FormEvent) => { event.preventDefault(); void run({ action: 'create-goal', goal }, 'Goal created. Its message appears in the channel within a few minutes.', () => setGoal(blankGoal)) }

  return <div className="grid min-w-0 gap-8">
    {result && <Notice tone={result.tone}>{result.text}</Notice>}

    <section className="grid min-w-0 gap-4" aria-labelledby="spectrum-heading">
      <div>
        <h3 id="spectrum-heading" className="text-lg font-semibold">Spectrum</h3>
        <p className="muted text-sm">Each member’s last 30 days become a mix of six colours. Members see theirs with <code>/spectrum</code>. Optionally give everyone the role of their main colour; Prism moves it as their style changes.</p>
      </div>
      {data.spectrum.lastError && <Notice tone="warn">{data.spectrum.lastError}</Notice>}
      {(!data.manageRoles.you || !data.manageRoles.prism) && <Notice tone="warn">Your account and Prism both need Manage Roles for colour roles.</Notice>}
      <form onSubmit={saveSpectrum}>
        <fieldset disabled={busy} className="grid min-w-0 max-w-2xl gap-4">
          <Toggle label="Give colour roles" checked={spectrum.enabled} onChange={enabled => setSpectrumDraft({ ...spectrum, enabled })}
            hint="Choose at least one role. Roles must sit below Prism’s highest role." />
          <div className="grid gap-3 sm:grid-cols-2">
            {spectrumKinds.map(kind => <div key={kind} className="grid gap-1">
              <span className="flex items-center gap-2 text-sm"><span aria-hidden className="inline-block size-3 rounded-full" style={{ background: hex(spectrumInfo[kind].color) }} />{spectrumInfo[kind].en} · {spectrumInfo[kind].th}</span>
              <SelectField label={`Role for ${spectrumInfo[kind].en}`} value={spectrum.roles[kind] ?? null} empty="No role"
                options={roles} onChange={id => setSpectrumDraft({ ...spectrum, roles: { ...spectrum.roles, [kind]: id ?? undefined } })} />
            </div>)}
          </div>
          <div><button className="button button-primary min-h-11" type="submit" disabled={busy}>{busy ? 'Saving…' : 'Save Spectrum'}</button></div>
        </fieldset>
      </form>
    </section>

    <section className="grid min-w-0 gap-4 border-t border-white/10 pt-6" aria-labelledby="goals-heading">
      <div>
        <h3 id="goals-heading" className="text-lg font-semibold">Server goals</h3>
        <p className="muted text-sm">The whole server works toward one number. Prism keeps a progress message up to date in the channel and rewards everyone who helped once the target is reached. Members check with <code>/goal</code>. Up to {data.goalLimit} at once.</p>
      </div>
      {data.goals.length > 0 && <ul className="grid gap-3">
        {data.goals.map(item => <li key={item.id} className="grid gap-1 rounded-xl border border-white/10 p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <strong>{item.title}</strong>
            <button className="button min-h-11" type="button" disabled={busy} onClick={() => void run({ action: 'end-goal', id: item.id }, 'Goal ended.')}>End goal</button>
          </div>
          <span className="muted text-sm">{item.progress.toLocaleString('en')} / {item.target.toLocaleString('en')} {goalMetricInfo[item.metric].en}
            {item.completedAt ? ' · Completed' : ''} · {item.repeatWeekly ? 'Weekly' : 'Ends'} {dateFormat.format(new Date(item.periodEnd))}</span>
          {item.lastError && <Notice tone="warn">{item.lastError}</Notice>}
        </li>)}
      </ul>}
      {data.goals.length < data.goalLimit && <form onSubmit={addGoal}>
        <fieldset disabled={busy} className="grid min-w-0 max-w-2xl gap-4">
          <TextField label="Goal name" value={goal.title} max={80} onChange={title => setGoal({ ...goal, title })} placeholder="เช่น ห้องเสียงคึกคักสัปดาห์นี้" />
          <SelectField label="What counts" value={goal.metric} empty="Choose" onChange={metric => metric && setGoal({ ...goal, metric: metric as GoalMetric })}
            options={goalMetrics.map(metric => ({ id: metric, label: `${goalMetricInfo[metric].en} · ${goalMetricInfo[metric].th}` }))}
            hint="Messages count once per Light cooldown, so spam does not help. Voice needs voice Light on; focus needs /focus." />
          <NumberField label="Target" value={goal.target} range={[1, 1_000_000]} onChange={target => setGoal({ ...goal, target })} />
          <ChannelPicker label="Progress message channel" value={goal.channelId} channels={data.channels} onChange={channelId => setGoal({ ...goal, channelId })} />
          <Toggle label="Repeat every week" checked={goal.repeatWeekly} onChange={repeatWeekly => setGoal({ ...goal, repeatWeekly })}
            hint="Weeks run Monday to Monday, Bangkok time. Off: the goal runs once for the days below." />
          {!goal.repeatWeekly && <NumberField label="Days" value={goal.days} range={[1, 30]} onChange={days => setGoal({ ...goal, days })} />}
          <NumberField label="Shards for each helper" value={goal.rewardShards} range={[0, 100_000]} onChange={rewardShards => setGoal({ ...goal, rewardShards })} hint="0 for none." />
          <SelectField label="Role for each helper" value={goal.rewardRoleId} empty="No role" options={roles} onChange={rewardRoleId => setGoal({ ...goal, rewardRoleId })} />
          <div><button className="button button-primary min-h-11" type="submit" disabled={busy || !goal.title.trim() || !goal.channelId}>{busy ? 'Saving…' : 'Create goal'}</button></div>
        </fieldset>
      </form>}
    </section>
  </div>
}

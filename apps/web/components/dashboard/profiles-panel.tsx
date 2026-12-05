'use client'

import { useState, type FormEvent } from 'react'
import { isUnicodeEmoji, toolLimits, type Facet, type ProfileSettings } from '@/lib/community/settings'
import { LoadState, Notice, NumberField, SaveButton, SelectField, TextField, Toggle, errorText, number, send, shortId, useDashboardData, useModuleSave, type Result, EmptyState } from './form-kit'

type Loaded = { settings: ProfileSettings; holders: Record<string, number>; lightEnabled: boolean }
const endpoint = '/api/dashboard/profiles'

export function ProfilesPanel({ guildId }: { guildId: string }) {
  const [reload, setReload] = useState(0)
  const { data, setData, error } = useDashboardData<Loaded>(`${endpoint}?guildId=${encodeURIComponent(guildId)}`, reload)
  const [draft, setDraft] = useState<ProfileSettings | null>(null)
  const saver = useModuleSave<ProfileSettings>(endpoint, guildId, 'profiles', settings => { if (data) setData({ ...data, settings }); setDraft(null) })
  const [award, setAward] = useState({ facetId: '', userId: '' })
  const [awardResult, setAwardResult] = useState<Result>(null)
  const [awarding, setAwarding] = useState(false)

  if (!data) return <LoadState error={error} retry={() => setReload(value => value + 1)} />
  const settings = draft ?? data.settings
  const update = (value: Partial<ProfileSettings>) => { saver.setResult(null); setDraft({ ...settings, ...value }) }
  const setFacet = (index: number, value: Partial<Facet>) => update({ facets: settings.facets.map((facet, position) => position === index ? { ...facet, ...value } : facet) })
  const badEmoji = settings.facets.some(facet => facet.emoji !== '' && !isUnicodeEmoji(facet.emoji))

  async function submitAward(action: 'award' | 'revoke', event?: FormEvent) {
    event?.preventDefault()
    if (awarding || !data) return
    setAwarding(true)
    setAwardResult(null)
    try {
      const body = await send<{ changed: boolean; holders: Record<string, number> }>(endpoint, 'POST', guildId, { action, facetId: award.facetId, userId: award.userId.trim() })
      setData({ ...data, holders: body.holders })
      setAwardResult({ tone: body.changed ? 'ok' : 'warn', text: body.changed ? (action === 'award' ? 'Facet awarded.' : 'Facet removed.') : action === 'award' ? 'The member already has this Facet.' : 'The member did not have this Facet.' })
    } catch (cause) {
      setAwardResult({ tone: 'error', text: errorText(cause, 'Could not confirm the change.') })
    } finally {
      setAwarding(false)
    }
  }

  const saved = data.settings.facets
  return <div className="min-w-0 space-y-6">
    <form onSubmit={event => { event.preventDefault(); void saver.save(settings) }} className="grid max-w-2xl gap-4">
      <Toggle label="Turn on profiles" checked={settings.enabled} onChange={enabled => update({ enabled })}
        hint="Adds /profile view and /profile bio. Profiles show Light level, Shards and Facets when those modules are on." />
      <fieldset className="grid gap-3"><legend className="text-sm font-medium">Facets <span className="muted font-normal">({settings.facets.length}/{toolLimits.facets})</span></legend>
        {settings.facets.length === 0 && <EmptyState title="No Facets yet" reason="This server has no profile Facets." action="Add one below with a name and emoji, then save." />}
        {settings.facets.map((facet, index) => <div key={facet.id} className="grid gap-3 rounded-lg border border-white/10 p-3">
          <div className="grid gap-3 sm:grid-cols-[6rem_1fr]">
            <label className="grid gap-1 text-sm font-medium">Emoji
              <input className="field min-h-11 w-full" value={facet.emoji} maxLength={8} placeholder="✨" onChange={event => setFacet(index, { emoji: event.target.value.trim() })} />
            </label>
            <TextField label="Name" example="Night owl" value={facet.name} max={toolLimits.facetName} onChange={name => setFacet(index, { name })} />
          </div>
          <TextField label="Description" example="Most active after midnight" value={facet.description} max={toolLimits.facetDescription} required={false} onChange={description => setFacet(index, { description })} />
          <Toggle label="Unlock automatically at a Light level" checked={facet.autoLevel !== null} disabled={!data.lightEnabled && facet.autoLevel === null}
            hint={data.lightEnabled ? undefined : 'Turn on Light · Levels to use this.'} onChange={on => setFacet(index, { autoLevel: on ? 10 : null })} />
          {facet.autoLevel !== null && <NumberField label="Level" value={facet.autoLevel} range={toolLimits.facetLevel} onChange={autoLevel => setFacet(index, { autoLevel })} />}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="muted text-xs">{number.format(data.holders[facet.id] ?? 0)} members awarded</span>
            <button type="button" className="button min-h-11" onClick={() => update({ facets: settings.facets.filter((_, position) => position !== index) })}>Remove</button>
          </div>
        </div>)}
        {settings.facets.length < toolLimits.facets && <button type="button" className="button min-h-11 w-fit"
          onClick={() => update({ facets: [...settings.facets, { id: shortId(), name: `Facet ${settings.facets.length + 1}`, emoji: '', description: '', autoLevel: null }] })}>Add Facet</button>}
      </fieldset>
      {badEmoji && <Notice tone="warn">Use a standard emoji (not a custom server emoji or text) for each Facet, or leave it empty.</Notice>}
      <p className="muted text-xs">Removing a Facet also removes it from every member who has it.</p>
      {saver.result && <Notice tone={saver.result.tone}>{saver.result.text}</Notice>}
      <SaveButton busy={saver.busy} disabled={badEmoji} />
    </form>

    <form onSubmit={event => submitAward('award', event)} className="grid max-w-2xl gap-3 rounded-xl border border-white/10 p-4" aria-labelledby="facet-award">
      <h3 id="facet-award" className="text-base font-semibold">Award a Facet</h3>
      {saved.length === 0 ? <p className="muted text-sm">Save at least one Facet first.</p> : <>
        <SelectField label="Facet" value={award.facetId || null} empty="Choose a Facet" options={saved.map(facet => ({ id: facet.id, label: `${facet.emoji} ${facet.name}`.trim() }))}
          onChange={facetId => setAward({ ...award, facetId: facetId ?? '' })} />
        <label className="grid gap-1 text-sm font-medium">Member ID
          <input className="field min-h-11 w-full" inputMode="numeric" pattern="\d{17,20}" required value={award.userId} onChange={event => setAward({ ...award, userId: event.target.value })} />
        </label>
        {awardResult && <Notice tone={awardResult.tone}>{awardResult.text}</Notice>}
        <div className="flex flex-wrap gap-2">
          <SaveButton busy={awarding} label="Award" disabled={!award.facetId} />
          <button type="button" className="button min-h-11" disabled={awarding || !award.facetId || !/^\d{17,20}$/.test(award.userId.trim())} onClick={() => submitAward('revoke')}>Remove from member</button>
        </div>
      </>}
    </form>
  </div>
}

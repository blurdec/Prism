'use client'

import { useLocale } from '@/components/i18n/locale-provider'
import { useState } from 'react'
import { type InviteTrackingReport } from '@/lib/dashboard/invite-tracking'
import { dateFormat, errorText, LoadState, Notice, send, useDashboardData } from './form-kit'

const endpoint = '/api/dashboard/invite-tracking'

export function InviteTrackingPanel({ guildId }: { guildId: string }) {
  const thai = useLocale() === 'th'
  const [reload, setReload] = useState(0)
  const [saving, setSaving] = useState(false)
  const [saveError, setSaveError] = useState('')
  const { data, setData, error } = useDashboardData<InviteTrackingReport>(endpoint + '?' + new URLSearchParams({ guildId }), reload)
  const refresh = () => setReload(value => value + 1)
  if (!data || error) return <LoadState error={error} retry={refresh} />

  async function save(enabled: boolean) {
    setSaveError('')
    setSaving(true)
    try {
      const saved = await send<{ enabled: boolean }>(endpoint, 'PATCH', guildId, { enabled })
      setData(current => current && { ...current, enabled: saved.enabled })
      refresh()
    } catch (cause) {
      setSaveError(errorText(cause, 'Could not save invite tracking.'))
    } finally {
      setSaving(false)
    }
  }

  return <div className="grid min-w-0 gap-4">
    {!data.workerConfigured && <Notice tone="warn">Prism can show invite links, but it can’t record which links new members used until it receives joins from Discord.</Notice>}
    {saveError && <Notice tone="error">{saveError}</Notice>}
    <p className="muted text-sm">Prism compares Discord invite counters after a member joins. A match is inferred. Missing, expired, changed, or ambiguous counters result in an unknown inviter.</p>
    <div className="flex flex-wrap items-center gap-2">
      <button type="button" className="button min-h-11" disabled={saving} onClick={() => void save(!data.enabled)}>
        {saving ? 'Saving…' : data.enabled ? 'Stop tracking' : 'Enable tracking'}
      </button>
      <button type="button" className="button min-h-11" disabled={saving} onClick={refresh}>Refresh report</button>
      <span role="status" className="muted text-sm">{data.enabled ? 'Tracking enabled' : 'Tracking disabled'}</span>
    </div>
    <p className="muted text-sm">{thai ? 'สมาชิกใช้ /invites เพื่อดูยอดของตัวเอง และ /invite leaderboard เพื่อดูอันดับในช่วง 30 วันเดียวกับหน้านี้' : 'Members can use /invites for their own total and /invite leaderboard for the same 30-day ranking shown here.'}</p>
    <p className="text-sm">Last 30 days: {data.matched.toLocaleString('en')} inferred matches, {data.unknown.toLocaleString('en')} unknown.</p>
    {data.inviters.length > 0 && <details className="rounded-xl border border-white/10 p-3">
      <summary className="flex min-h-11 cursor-pointer items-center text-sm font-medium">Inviter ranking</summary>
      <ol className="divide-y divide-white/10">
        {data.inviters.map(inviter => <li key={inviter.id} className="flex flex-wrap justify-between gap-2 py-2 text-sm">
          <span className="break-all">Member {inviter.id}</span><span>{inviter.joins} matched</span>
        </li>)}
      </ol>
    </details>}
    {data.joins.length === 0 ? <Notice>No joins have been recorded during this period.</Notice> :
      <ul className="divide-y divide-white/10 rounded-xl border border-white/10" aria-label="Latest tracked member joins">
        {data.joins.map((join, index) => <li key={join.memberId + ':' + join.joinedAt + ':' + index} className="flex flex-wrap items-center justify-between gap-2 p-3 text-sm">
          <span className="min-w-0 break-all">Member {join.memberId}
            <span className="muted block text-xs">{join.inviterId ? 'Likely inviter ' + join.inviterId : 'Inviter unknown'}</span>
          </span>
          <time className="muted text-xs" dateTime={join.joinedAt}>{dateFormat.format(new Date(join.joinedAt))}</time>
        </li>)}
      </ul>}
  </div>
}

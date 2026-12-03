'use client'

import { useState } from 'react'

type Channel = { id: string; name: string }

export function ChannelAccessCheck({ guildId }: { guildId: string }) {
  const [loading, setLoading] = useState(false)
  const [channels, setChannels] = useState<Channel[] | null>(null)
  const [failed, setFailed] = useState(false)

  async function checkAccess() {
    setLoading(true)
    setFailed(false)
    setChannels(null)
    try {
      const query = new URLSearchParams({ guildId })
      const response = await fetch(`/api/embeds/channels?${query}`, {
        cache: 'no-store', signal: AbortSignal.timeout(8_000),
      })
      if (!response.ok) throw new Error('Channel check failed')
      const result = await response.json() as { channels: Channel[] }
      setChannels(result.channels)
    } catch {
      setFailed(true)
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="rounded-xl border border-indigo-300/20 bg-indigo-400/5 p-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="font-semibold">Embed channel access</h3>
          <p className="muted mt-1 text-sm">Checks where you and Prism can send embeds.</p>
        </div>
        <button type="button" className="button" disabled={loading} onClick={() => void checkAccess()}>
          {loading ? 'Checking…' : 'Check access'}
        </button>
      </div>
      <p role="status" className={failed || channels ? 'mt-3 text-sm' : 'sr-only'}>
        {failed ? 'Access could not be checked. Verify Prism is installed and try again.'
          : channels?.length ? `${channels.length} eligible ${channels.length === 1 ? 'channel' : 'channels'}`
            : channels ? 'No eligible channels found. Check View Channel, Send Messages, and Embed Links for you and Prism.' : ''}
      </p>
      {!!channels?.length && <ul className="mt-2 grid max-h-40 gap-1 overflow-y-auto text-sm sm:grid-cols-2">
        {channels.map(channel => <li key={channel.id} className="min-w-0 break-words text-indigo-100">#{channel.name}</li>)}
      </ul>}
    </div>
  )
}

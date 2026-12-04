'use client'

import { useState } from 'react'
import { AutoReactsPanel } from './auto-reacts-panel'
import { ReactionRolesPanel } from './reaction-roles-panel'

export function ReactionsPanel({ guildId }: { guildId: string }) {
  const [view, setView] = useState<'roles' | 'automatic'>('roles')
  return <div className="grid min-w-0 gap-4">
    <div className="flex flex-wrap gap-2" role="group" aria-label="Reactions settings">
      <button type="button" className="button min-h-11" aria-pressed={view === 'roles'} onClick={() => setView('roles')}>Reaction roles</button>
      <button type="button" className="button min-h-11" aria-pressed={view === 'automatic'} onClick={() => setView('automatic')}>Auto Reacts</button>
    </div>
    {view === 'roles' ? <ReactionRolesPanel guildId={guildId} /> : <AutoReactsPanel guildId={guildId} />}
  </div>
}

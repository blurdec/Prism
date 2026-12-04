import { Server } from 'lucide-react'
import styles from './dashboard.module.css'

export function ServerMark({ iconUrl, compact = false }: { iconUrl?: string | null; compact?: boolean }) {
  return (
    <span className={`${styles.serverMark} ${iconUrl ? styles.serverMarkImage : ''} ${compact ? 'size-9' : 'size-10 sm:size-11'}`} aria-hidden="true">
      {iconUrl ? <span className="size-full bg-cover" style={{ backgroundImage: `url(${JSON.stringify(iconUrl)})` }} /> : <Server size={compact ? 16 : 19} />}
    </span>
  )
}

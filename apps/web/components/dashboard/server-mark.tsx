import { Server } from 'lucide-react'
import styles from './dashboard.module.css'

export function ServerMark({ iconUrl, large = false }: { iconUrl?: string | null; large?: boolean }) {
  return (
    <span className={`${styles.serverMark} ${large ? 'size-12 sm:size-14' : 'size-10 sm:size-11'}`} aria-hidden="true">
      {iconUrl ? <span className="size-full bg-cover" style={{ backgroundImage: `url(${JSON.stringify(iconUrl)})` }} /> : <Server size={large ? 24 : 19} />}
    </span>
  )
}

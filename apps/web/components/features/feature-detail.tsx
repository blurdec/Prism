import { ArrowRight, BookOpen, LayoutDashboard } from 'lucide-react'
import Link from 'next/link'
import type { ReactNode } from 'react'
import { PreviewBadge } from '@/components/home/preview-badge'
import { features, type FeatureId } from './catalog'
import styles from './feature-detail.module.css'

const featureIds = Object.keys(features) as FeatureId[]

export function FeatureDetail({ feature, preview, children }: { feature: FeatureId; preview: ReactNode; children?: ReactNode }) {
  const { label, title, description, previewDescription, icon: Icon, action, capabilities } = features[feature]

  return (
    <main className={`page-shell ${styles.page}`} data-feature={feature}>
      <header className={styles.hero}>
        <div className={styles.intro}>
          <div className={styles.category}>
            <span><Icon size={17} aria-hidden="true" /> {label}</span>
            <PreviewBadge />
          </div>
          <h1>{title}</h1>
          <p>{description}</p>
          <div className={styles.actions}>
            <a href={action.href} className="button button-primary">{action.label}<ArrowRight size={16} aria-hidden="true" /></a>
            <Link href="/dashboard" className="button"><LayoutDashboard size={16} aria-hidden="true" /> เปิดแดชบอร์ด</Link>
          </div>
          <p className={styles.availability}>{previewDescription}</p>
        </div>
        <div className={styles.stage}>
          {preview}
        </div>
      </header>

      <section className={styles.capabilities} aria-labelledby="feature-capabilities">
        <h2 id="feature-capabilities">ฟีเจอร์ที่ออกแบบไว้</h2>
        <ul>
          {capabilities.map(({ label: capability, explanation, icon: CapabilityIcon }) => (
            <li key={capability}>
              <CapabilityIcon size={20} aria-hidden="true" />
              <h3>{capability}</h3>
              <p>{explanation}</p>
            </li>
          ))}
        </ul>
      </section>

      {children}

      <nav className={styles.related} aria-label="ฟีเจอร์อื่นของ Prism">
        {featureIds.filter((id) => id !== feature).map((id) => {
          const { label: relatedLabel, icon: RelatedIcon } = features[id]
          return <Link key={id} href={`/features/${id}`}><RelatedIcon size={17} aria-hidden="true" /> {relatedLabel}<ArrowRight size={15} aria-hidden="true" /></Link>
        })}
        <Link href="/commands"><BookOpen size={17} aria-hidden="true" /> คู่มือคำสั่ง<ArrowRight size={15} aria-hidden="true" /></Link>
      </nav>
    </main>
  )
}

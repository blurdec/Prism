import { ArrowRight, BookOpen, LayoutDashboard } from 'lucide-react'
import Link from 'next/link'
import type { ReactNode } from 'react'
import { localize, localizePath, type Locale } from '@/lib/i18n'
import { AvailabilityBadge } from '@/components/product/availability'
import { features as productFeatures } from '@/lib/product'
import { features, type FeatureId } from './catalog'
import styles from './feature-detail.module.css'

const featureIds = Object.keys(features) as FeatureId[]

export function FeatureDetail({ locale, feature, preview, children }: { locale: Locale; feature: FeatureId; preview: ReactNode; children?: ReactNode }) {
  const { label, title, description, previewDescription, icon: Icon, action, capabilities } = features[feature]

  const status = productFeatures.find(item => item.id === feature)?.status ?? 'coming-soon'

  return (
    <main className={`page-shell ${styles.page}`} data-feature={feature}>
      <header className={styles.hero}>
        <div className={styles.intro}>
          <div className={styles.category}>
            <span><Icon size={17} aria-hidden="true" /> {label[locale]}</span>
            <AvailabilityBadge locale={locale} status={status} />
          </div>
          <h1>{title[locale]}</h1>
          <p>{description[locale]}</p>
          <div className={styles.actions}>
            <Link href={localizePath(action.href, locale)} className="button button-primary">{action.label[locale]}<ArrowRight size={16} aria-hidden="true" /></Link>
            <Link href={localizePath("/dashboard", locale)} className="button"><LayoutDashboard size={16} aria-hidden="true" /> {localize(locale, "เปิดแดชบอร์ด", "Open dashboard")}</Link>
          </div>
          <p className={styles.availability}>{previewDescription[locale]}</p>
        </div>
        <div className={styles.stage}>
          {preview}
        </div>
      </header>

      <section className={styles.capabilities} aria-labelledby="feature-capabilities">
        <h2 id="feature-capabilities">{localize(locale, "ฟีเจอร์ที่ออกแบบไว้", "Planned capabilities")}</h2>
        <ul>
          {capabilities.map(({ label: capability, explanation, icon: CapabilityIcon }) => (
            <li key={capability.en}>
              <CapabilityIcon size={20} aria-hidden="true" />
              <h3>{capability[locale]}</h3>
              <p>{explanation[locale]}</p>
            </li>
          ))}
        </ul>
      </section>

      {children}

      <nav className={styles.related} aria-label={localize(locale, "ฟีเจอร์อื่นของ Prism", "More Prism features")}>
        {featureIds.filter((id) => id !== feature).map((id) => {
          const { label: relatedLabel, icon: RelatedIcon } = features[id]
          return <Link key={id} href={localizePath(`/features/${id}`, locale)}><RelatedIcon size={17} aria-hidden="true" /> {relatedLabel[locale]}<ArrowRight size={15} aria-hidden="true" /></Link>
        })}
        <Link href={localizePath("/commands", locale)}><BookOpen size={17} aria-hidden="true" /> {localize(locale, "คู่มือคำสั่ง", "Command guide")}<ArrowRight size={15} aria-hidden="true" /></Link>
      </nav>
    </main>
  )
}

import { ArrowRight, BellRing, Boxes, Headphones, Layers3, LayoutDashboard, Ticket } from 'lucide-react'
import { localizePath, type Locale } from '@/lib/i18n'
import { features } from '@/lib/product'
import { AvailabilityBadge } from './availability'
const icons = { dashboard: LayoutDashboard, music: Headphones, alerts: BellRing, cards: Layers3, rooms: Boxes, tickets: Ticket }

/** `brief` uses the one-line summary and drops the badge on features that are already available. */
export function FeatureGrid({ locale, brief = false }: { locale: Locale; brief?: boolean }) {
  return <ul className="product-feature-grid">{features.map(feature => {
    const Icon = icons[feature.id]
    const text = brief && 'summary' in feature ? feature.summary : feature.description
    return <li key={feature.id}>
      <a className="product-feature" href={localizePath(feature.href, locale)}>
        <span className="product-feature-top"><Icon size={20} aria-hidden /><ArrowRight size={16} className="product-feature-arrow" aria-hidden /></span>
        <h3>{feature.title[locale]}{(!brief || feature.status !== 'available') && <AvailabilityBadge status={feature.status} locale={locale} />}</h3>
        <p>{text[locale]}</p>
      </a>
    </li>
  })}</ul>
}

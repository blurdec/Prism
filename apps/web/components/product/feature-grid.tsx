import { ArrowUpRight, BellRing, Boxes, Headphones, Layers3, LayoutDashboard, Ticket } from 'lucide-react'
import { localizePath, type Locale } from '@/lib/i18n'
import { features } from '@/lib/product'
import { AvailabilityBadge } from './availability'
const icons = { dashboard: LayoutDashboard, music: Headphones, alerts: BellRing, cards: Layers3, rooms: Boxes, tickets: Ticket }

export function FeatureGrid({ locale }: { locale: Locale }) {
  return <div className="product-feature-grid">{features.map(feature => {
    const Icon = icons[feature.id]
    return <a className="product-feature" href={localizePath(feature.href, locale)} key={feature.id}>
      <div className="product-feature-top"><Icon size={22} aria-hidden /><AvailabilityBadge status={feature.status} locale={locale} /></div>
      <h3>{feature.title[locale]}</h3><p>{feature.description[locale]}</p><ArrowUpRight size={15} className="product-feature-arrow" aria-hidden />
    </a>
  })}</div>
}

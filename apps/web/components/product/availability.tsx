import { availabilityLabels, type Availability } from '@/lib/product'
import type { Locale } from '@/lib/i18n'
export function AvailabilityBadge({ status, locale }: { status: Availability; locale: Locale }) {
  return <span className="product-badge" data-status={status}>{availabilityLabels[status][locale]}</span>
}

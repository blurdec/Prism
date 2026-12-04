import { FeatureDetail } from '@/components/features/feature-detail'
import { getLocale, localize } from '@/lib/i18n'
import { pageMetadata } from '@/lib/site-metadata'

export function generateMetadata() {
  const locale = getLocale()
  return pageMetadata({
    locale,
    title: localize(locale, 'จัดห้อง Discord ด้วยเทมเพลต', 'Discord channel templates'),
    description: localize(locale, 'พรีวิวการจัดห้อง Discord ด้วยเทมเพลต Prism ดูห้องเดิม ห้องใหม่ และสิทธิ์ที่ต้องใช้', 'Learn about Discord channel layouts with Prism. Review existing channels, new channels, and required permissions.'),
    path: '/features/rooms',
  })
}

export default function RoomsPage() {
  return <FeatureDetail locale={getLocale()} feature="rooms" />
}

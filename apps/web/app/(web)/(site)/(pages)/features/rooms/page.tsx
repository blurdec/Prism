import { FeatureDetail } from '@/components/features/feature-detail'
import { getLocale } from '@/lib/site-locale'
import { localize } from '@/lib/i18n'
import { pageMetadata } from '@/lib/site-metadata'

export async function generateMetadata() {
  const locale = await getLocale()
  return pageMetadata({
    locale,
    title: localize(locale, 'จัดห้อง Discord ด้วยเทมเพลต', 'Discord channel templates'),
    description: localize(locale, 'พรีวิวการจัดห้อง Discord ด้วยเทมเพลต Prism ดูห้องเดิม ห้องใหม่ และสิทธิ์ที่ต้องใช้', 'Learn about Discord channel layouts with Prism. Review existing channels, new channels, and required permissions.'),
    path: '/features/rooms',
  })
}

export default async function RoomsPage() {
  return <FeatureDetail locale={await getLocale()} feature="rooms" />
}

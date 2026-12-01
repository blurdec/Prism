import { FeatureDetail } from '@/components/features/feature-detail'
import { RoomsPreview } from '@/components/features/feature-preview'
import { getLocale, localize } from '@/lib/i18n'
import { pageMetadata } from '@/lib/site-metadata'

type PageProps = { params: Promise<{ locale: string }> }

export async function generateMetadata({ params }: PageProps) {
  const locale = await getLocale(params)
  return pageMetadata({
    locale,
    title: localize(locale, 'จัดห้อง Discord ด้วยเทมเพลต', 'Discord channel templates'),
    description: localize(locale, 'พรีวิวการจัดห้อง Discord ด้วยเทมเพลต Prism ดูห้องเดิม ห้องใหม่ และสิทธิ์ที่ต้องใช้', 'Preview Discord channel layouts with Prism. Review existing channels, new channels, and required permissions.'),
    path: '/features/rooms',
  })
}

export default async function RoomsPage({ params }: PageProps) {
  const locale = await getLocale(params)
  return <FeatureDetail locale={locale} feature="rooms" preview={<RoomsPreview locale={locale} />} />
}

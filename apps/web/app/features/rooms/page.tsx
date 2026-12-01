import { FeatureDetail } from '@/components/features/feature-detail'
import { RoomsPreview } from '@/components/features/feature-preview'
import { pageMetadata } from '@/lib/site-metadata'

export const metadata = pageMetadata({
  title: 'จัดห้อง Discord ด้วยเทมเพลต',
  description: 'พรีวิวการจัดห้อง Discord ด้วยเทมเพลต Prism ดูห้องเดิม ห้องใหม่ และสิทธิ์ที่ต้องใช้',
  path: '/features/rooms',
})

export default function RoomsPage() {
  return <FeatureDetail feature="rooms" preview={<RoomsPreview />} />
}

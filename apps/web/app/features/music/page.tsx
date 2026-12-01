import { FeatureDetail } from '@/components/features/feature-detail'
import { MusicPreview } from '@/components/features/feature-preview'
import { pageMetadata } from '@/lib/site-metadata'

export const metadata = pageMetadata({
  title: 'ระบบเพลง Discord',
  description: 'ดูพรีวิวคิวเพลง Prism การควบคุมเครื่องเล่น และบทบาท DJ สำหรับห้องเสียง Discord',
  path: '/features/music',
})

export default function MusicPage() {
  return <FeatureDetail feature="music" preview={<MusicPreview />} />
}

import { FeatureDetail } from '@/components/features/feature-detail'
import { getLocale, localize } from '@/lib/i18n'
import { pageMetadata } from '@/lib/site-metadata'

export function generateMetadata() {
  const locale = getLocale()
  return pageMetadata({
    locale,
    title: localize(locale, 'ระบบเพลง Discord', 'Discord music'),
    description: localize(locale, 'ดูพรีวิวคิวเพลง Prism และการควบคุมเครื่องเล่นสำหรับห้องเสียง Discord', 'Learn about the Prism music queue and playback controls for Discord voice channels.'),
    path: '/features/music',
  })
}

export default function MusicPage() {
  return <FeatureDetail locale={getLocale()} feature="music" />
}

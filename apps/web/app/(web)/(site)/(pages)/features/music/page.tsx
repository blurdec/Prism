import { FeatureDetail } from '@/components/features/feature-detail'
import { getLocale } from '@/lib/site-locale'
import { localize } from '@/lib/i18n'
import { pageMetadata } from '@/lib/site-metadata'

export async function generateMetadata() {
  const locale = await getLocale()
  return pageMetadata({
    locale,
    title: localize(locale, 'ระบบเพลง Discord', 'Discord music'),
    description: localize(locale, 'ดูพรีวิวคิวเพลง Prism และการควบคุมเครื่องเล่นสำหรับห้องเสียง Discord', 'Learn about the Prism music queue and playback controls for Discord voice channels.'),
    path: '/features/music',
  })
}

export default async function MusicPage() {
  return <FeatureDetail locale={await getLocale()} feature="music" />
}

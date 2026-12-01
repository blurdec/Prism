import { FeatureDetail } from '@/components/features/feature-detail'
import { MusicPreview } from '@/components/features/feature-preview'
import { getLocale, localize } from '@/lib/i18n'
import { pageMetadata } from '@/lib/site-metadata'

type PageProps = { params: Promise<{ locale: string }> }

export async function generateMetadata({ params }: PageProps) {
  const locale = await getLocale(params)
  return pageMetadata({
    locale,
    title: localize(locale, 'ระบบเพลง Discord', 'Discord music'),
    description: localize(locale, 'ดูพรีวิวคิวเพลง Prism การควบคุมเครื่องเล่น และบทบาท DJ สำหรับห้องเสียง Discord', 'Preview the Prism music queue, playback controls, and DJ role for Discord voice channels.'),
    path: '/features/music',
  })
}

export default async function MusicPage({ params }: PageProps) {
  const locale = await getLocale(params)
  return <FeatureDetail locale={locale} feature="music" preview={<MusicPreview locale={locale} />} />
}

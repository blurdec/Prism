import { getLocale } from '@/lib/site-locale'
import { localize } from '@/lib/i18n'
import { pageMetadata } from '@/lib/site-metadata'
import Link from '@/components/i18n/link'
import { FeatureGrid } from '@/components/product/feature-grid'
import { dashboardFeatureGroups } from '@/components/dashboard/feature-library-data'
export async function generateMetadata() {
  const locale = await getLocale()
  return pageMetadata({ title: localize(locale, 'ฟีเจอร์ Prism', 'Prism features'), description: localize(locale, 'ดูสถานะฟีเจอร์', 'Check Prism feature availability.'), path: '/features', locale })
}
export default async function FeaturesPage() {
  const locale = await getLocale()
  const t = (th: string, en: string) => localize(locale, th, en)
  const count = dashboardFeatureGroups.reduce((sum, group) => sum + group.features.length, 0)
  return <main className="page"><div className="wrap">
    <div className="crumb"><Link href="/">{t('หน้าแรก', 'Home')}</Link><span>›</span><span>{t('ฟีเจอร์', 'Features')}</span></div>
    <div className="ph1"><div><p className="m">FEATURE LIBRARY // {count} MODULES</p><h1>{t('สำรวจ', 'Explore Prism')} <span>{t('ฟีเจอร์ Prism', 'features')}</span></h1><p className="lead">{t('ดูโมดูลทั้งหมดในแดชบอร์ด และดูว่าฟีเจอร์ไหนต้องตั้งค่าก่อนใช้', 'Browse every dashboard module and see which features require setup.')}</p></div></div>
    <FeatureGrid />
  </div></main>
}

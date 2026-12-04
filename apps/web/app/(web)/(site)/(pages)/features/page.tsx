import { getLocale, localize } from '@/lib/i18n'
import { pageMetadata } from '@/lib/site-metadata'
import { FeatureGrid } from '@/components/product/feature-grid'
export function generateMetadata() {
  const locale = getLocale()
  return pageMetadata({ title: localize(locale, 'ฟีเจอร์ Prism', 'Prism features'), description: localize(locale, 'ดูสถานะฟีเจอร์', 'Check Prism feature availability.'), path: '/features', locale })
}
export default function FeaturesPage() {
  const locale = getLocale()
  const t = (th: string, en: string) => localize(locale, th, en)
  return <main className="page-shell product-page"><header className="product-page-header"><h1>{t('ฟีเจอร์ Prism', 'Explore Prism features')}</h1><p>{t('ดูสิ่งที่เปิดใช้แล้ว ระบบเบต้าที่ต้องตั้งค่า และงานที่กำลังพัฒนา', 'Browse every dashboard module and see which features require setup.')}</p></header>
    <FeatureGrid />
  </main>
}

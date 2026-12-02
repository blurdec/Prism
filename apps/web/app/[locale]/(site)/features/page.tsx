import { getLocale, localize, localizePath } from '@/lib/i18n'
import { pageMetadata } from '@/lib/site-metadata'
import { FeatureGrid } from '@/components/product/feature-grid'
type Props = { params: Promise<{ locale: string }> }
export async function generateMetadata({ params }: Props) {
  const locale = await getLocale(params)
  return pageMetadata({ title: localize(locale, 'ฟีเจอร์ Prism', 'Prism features'), description: localize(locale, 'ดูสถานะฟีเจอร์', 'Check Prism feature availability.'), path: '/features', locale })
}
export default async function FeaturesPage({ params }: Props) {
  const locale = await getLocale(params)
  const t = (th: string, en: string) => localize(locale, th, en)
  return <main className="page-shell product-page"><header className="product-page-header"><h1>{t('ฟีเจอร์ Prism', 'Explore Prism features')}</h1><p>{t('ดูสิ่งที่เปิดใช้แล้ว ระบบเบต้าที่ต้องตั้งค่า และงานที่กำลังพัฒนา', 'See what is available, what requires a beta setup, and what is in development.')}</p></header>
    <FeatureGrid locale={locale} /><p className="product-page-link"><a className="button" href={localizePath('/demo', locale)}>{t('ลองเดโมบนเว็บ', 'Try the web demo')}</a></p>
  </main>
}

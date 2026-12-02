import { getLocale, localize, localizePath } from '@/lib/i18n'
import { pageMetadata } from '@/lib/site-metadata'

type Props = { params: Promise<{ locale: string }> }
import { AvailabilityBadge } from '@/components/product/availability'
import { features } from '@/lib/product'

export async function generateMetadata({ params }: Props) {
  const locale = await getLocale(params)
  return pageMetadata({ title: localize(locale, 'แผนใช้งาน Prism', 'Prism plans'), description: localize(locale, 'ฟีเจอร์ในแผนฟรีและแผนพัฒนา', 'See what is included for free and what is on the roadmap.'), path: '/premium', locale })
}

export default async function PlansPage({ params }: Props) {
  const locale = await getLocale(params)
  const t = (th: string, en: string) => localize(locale, th, en)
  return <main className="page-shell product-page">
    <header className="product-page-header"><h1>{t('เริ่มใช้ฟรีกับ Prism', 'Start with Prism for free')}</h1><p>{t('ดูสิ่งที่เปิดให้ใช้และข้อจำกัดของเบต้าก่อนติดตั้ง', 'See what you can use today and review beta limits before installing.')}</p></header>
    <div className="product-plans">
      <section className="product-plan"><AvailabilityBadge status="available" locale={locale} /><h2>{t('แผนฟรี', 'Free')}</h2><p className="product-plan-price">{t('ฟรี', '$0')}</p>
        <ul><li>{t('คู่มือคำสั่ง สารานุกรมการ์ด และเดโมเว็บ', 'Command guide, Card Codex, and web demos')}</li><li>{t('แดชบอร์ดเบต้าต้องเชื่อม Discord และฐานข้อมูล', 'Beta dashboard requires Discord and a configured database')}</li><li>{t('แจ้งเตือนเบต้าจำกัดหนึ่งช่อง Twitch ต่อเซิร์ฟเวอร์', 'Beta alerts support one Twitch channel per server')}</li><li>{t('เพลงเบต้าต้องมี Voice Worker และคลังเสียง', 'Beta music requires a hosted Voice Worker and audio catalog')}</li></ul>
        <a className="button button-primary" href={localizePath('/invite', locale)}>{t('เพิ่มใน Discord', 'Add to Discord')}</a>
      </section>
      <section className="product-plan"><AvailabilityBadge status="coming-soon" locale={locale} /><h2>{t('แผนพัฒนา', 'Roadmap')}</h2>
        <ul>{features.filter(feature => feature.status === 'coming-soon').map(feature => <li key={feature.id}>{feature.title[locale]}</li>)}<li>{t('เครดิตและคลังการ์ดถาวร', 'Persistent cards and credits')}</li><li>{t('ข้อจำกัดและสิทธิ์ของแผนในอนาคตยังอยู่ระหว่างกำหนด', 'Future plan limits and entitlements are still to be decided.')}</li></ul>
        <a className="button" href={localizePath('/docs#roadmap', locale)}>{t('ดูแผนพัฒนา', 'View roadmap')}</a>
      </section>
    </div>
  </main>
}

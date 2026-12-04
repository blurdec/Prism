import Image from 'next/image'
import { ArrowRight, BookOpen, LayoutDashboard, UserPlus } from 'lucide-react'
import { getLocale, localize, localizePath } from '@/lib/i18n'
import { siteUrl } from '@/lib/site-metadata'
import { previewDashboard } from '@/lib/dashboard/preview'
import { HomeMusicPlayer } from '@/components/home/home-music-player'
import { FeatureGrid } from '@/components/product/feature-grid'
import { ActivityChart } from '@/components/dashboard/activity-chart'

export default function Home() {
  const locale = getLocale()
  const t = (th: string, en: string) => localize(locale, th, en)
  const href = (path: string) => localizePath(path, locale)
  const website = { '@context': 'https://schema.org', '@type': 'WebSite', name: 'Prism', url: new URL(href('/'), siteUrl).href, inLanguage: locale }
  const { stats } = previewDashboard('1100000000000000001', null, locale)
  const invite = <a href={href('/invite')} className="button button-primary"><UserPlus size={17} aria-hidden />{t('เพิ่มใน Discord', 'Add to Discord')}</a>
  const more = (path: string, label: string) => <a href={href(path)} className="home-link">{label}<ArrowRight size={16} aria-hidden /></a>
  return <main className="home">
    <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(website).replace(/</g, '\\u003c') }} />
    <section className="home-hero page-shell" aria-labelledby="home-title">
      <div className="home-hero-copy">
        <h1 id="home-title">{t('ดูแลชุมชน Discord', 'Run your Discord')} <span>{t('จากที่เดียว', 'community.')}</span></h1>
        <p>{t('Prism คือบอท Discord ที่ตั้งค่าและดูแลได้จากเบราว์เซอร์', 'Prism is a Discord bot you set up and run from the browser.')}</p>
        <div className="home-actions">{invite}<a href={href('/dashboard')} className="button"><LayoutDashboard size={17} aria-hidden />{t('เปิดแดชบอร์ด', 'Open Dashboard')}</a></div>
      </div>
      <div className="home-hero-art" aria-hidden="true"><Image unoptimized src="/brand/prism-original.png" alt="" width="1280" height="1004" fetchPriority="high" decoding="async" /></div>
    </section>

    <section className="home-features page-shell" aria-labelledby="features-title">
      <h2 id="features-title" className="sr-only">{t('ฟีเจอร์', 'Features')}</h2>
      <FeatureGrid locale={locale} brief />
    </section>

    <section className="home-section page-shell" id="music-player" aria-labelledby="home-music-title">
      <header className="home-heading"><h2 id="home-music-title">Prism Sound Lab</h2>{more('/docs/music', t('คู่มือเพลง', 'Music guide'))}</header>
      <HomeMusicPlayer />
    </section>

    {stats && <section className="home-section page-shell" aria-labelledby="dashboard-title">
      <header className="home-heading">
        <div><h2 id="dashboard-title">{t('ลองใช้แดชบอร์ด Prism', 'Explore the Prism dashboard')}</h2><p>{t('ข้อมูลตัวอย่างจากเซิร์ฟเวอร์จำลอง', 'Sample data from a demo server.')}</p></div>
        {more('/dashboard', t('เปิดแดชบอร์ด', 'Open Dashboard'))}
      </header>
      <ActivityChart stats={stats} />
    </section>}

    <section className="home-final page-shell" aria-labelledby="home-final-title">
      <h2 id="home-final-title">{t('เริ่มตั้งค่า Prism สำหรับเซิร์ฟเวอร์ของคุณ', 'Set up Prism for your server')}</h2>
      <div className="home-actions">{invite}<a href={href('/docs')} className="button"><BookOpen size={17} aria-hidden />{t('คู่มือเริ่มต้น', 'Getting started')}</a></div>
      <p>{t('Prism ไม่ขอสิทธิ์ Administrator และ Discord จะแสดงทุกสิทธิ์ที่ขอให้ตรวจก่อนอนุญาต', 'Prism doesn’t ask for Administrator, and Discord lists every permission it requests before you approve.')}</p>
    </section>
  </main>
}

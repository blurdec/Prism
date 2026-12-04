import Image from 'next/image'
import { ArrowRight, BookOpen, LayoutDashboard, Plus, UserPlus } from 'lucide-react'
import { getLocale, localize, localizePath } from '@/lib/i18n'
import { questions } from '@/lib/product'
import { siteUrl } from '@/lib/site-metadata'
import { previewDashboard } from '@/lib/dashboard/preview'
import { HomeMusicPlayer } from '@/components/home/home-music-player'
import { DiscordPreview } from '@/components/home/discord-preview'
import { FeatureGrid } from '@/components/product/feature-grid'
import { ProductShowcase } from '@/components/product/showcase'
import { readSupportInvite } from '@/lib/discord/support-invite'
import { DiscordSupportLink } from '@/components/shell/discord-support-link'

export default function Home() {
  const locale = getLocale()
  const t = (th: string, en: string) => localize(locale, th, en)
  const href = (path: string) => localizePath(path, locale)
  const website = { '@context': 'https://schema.org', '@type': 'WebSite', name: 'Prism', url: new URL(href('/'), siteUrl).href, inLanguage: locale }
  const demoGuildId = '1100000000000000001'
  const { stats, settings } = previewDashboard(demoGuildId, null, locale)
  const support = readSupportInvite()
  const invite = <a href={href('/invite')} className="button button-primary"><UserPlus size={17} aria-hidden />{t('เพิ่มใน Discord', 'Add to Discord')}</a>
  const more = (path: string, label: string) => <a href={href(path)} className="home-link">{label}<ArrowRight size={16} aria-hidden /></a>
  return <main className="home">
    <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(website).replace(/</g, '\\u003c') }} />
    <section className="home-hero page-shell" aria-labelledby="home-title">
      <div className="home-hero-copy">
        <h1 id="home-title">{t('ดูแลชุมชน Discord', 'Run your Discord')} <span>{t('จากที่เดียว', 'community.')}</span></h1>
        <p>{t('จัดการเซิร์ฟเวอร์ ตั้งแจ้งเตือนไลฟ์ Twitch และลองใช้เครื่องมือเพลง จัดห้อง และทิกเก็ต', 'Manage your server from one dashboard, set up Twitch alerts, and explore tools for music, channels, and support.')}</p>
        <div className="home-actions">{invite}<a href={href('/dashboard')} className="button"><LayoutDashboard size={17} aria-hidden />{t('เปิดแดชบอร์ด', 'Open Dashboard')}</a></div>
      </div>
      <div className="home-hero-art" aria-hidden="true"><Image unoptimized src="/brand/prism-original.png" alt="" width="1280" height="1004" fetchPriority="high" decoding="async" /></div>
    </section>

    <section className="home-section page-shell" aria-labelledby="features-title">
      <header className="home-heading"><h2 id="features-title">{t('เครื่องมือสำหรับเซิร์ฟเวอร์', 'Tools for your server')}</h2>{more('/features', t('ดูทุกฟีเจอร์', 'All features'))}</header>
      <FeatureGrid locale={locale} brief />
    </section>

    <section className="home-section page-shell" id="music-player" aria-labelledby="home-music-title">
      <header className="home-heading"><h2 id="home-music-title">Prism Sound Lab</h2>{more('/docs/music', t('คู่มือเพลง', 'Music guide'))}</header>
      <HomeMusicPlayer />
    </section>

    <section className="home-section page-shell" aria-labelledby="dashboard-title">
      <header className="home-heading"><h2 id="dashboard-title">{t('ลองใช้แดชบอร์ด Prism', 'Explore the Prism dashboard')}</h2>{more('/dashboard', t('เปิดแดชบอร์ด', 'Open Dashboard'))}</header>
      {stats && settings && <ProductShowcase stats={stats} settings={settings} guildId={demoGuildId} />}
    </section>

    <section className="home-section home-split page-shell" aria-labelledby="community-title">
      <div className="home-split-copy">
        <h2 id="community-title">{t('Prism ในชุมชน Discord', 'Prism in your community')}</h2>
        <p>{t('มีคำถามหรือไอเดีย คุยกับทีม Prism ได้เลย', 'Questions or ideas? Talk to the Prism team.')}</p>
        {support ? <DiscordSupportLink href={support} className="button">{t('เข้าร่วมชุมชน', 'Join the community')}</DiscordSupportLink> : <a href={href('/docs/support')} className="button">{t('ศูนย์ช่วยเหลือ', 'Support center')}</a>}
      </div>
      <DiscordPreview locale={locale} />
    </section>

    <section className="home-section home-split page-shell" aria-labelledby="homepage-faq">
      <div className="home-split-copy">
        <h2 id="homepage-faq">{t('คำถามที่พบบ่อย', 'Frequently asked questions')}</h2>
        {more('/faq', t('ดู FAQ ทั้งหมด', 'See all FAQs'))}
      </div>
      <div className="home-faq">{questions.map(([question, answer]) => <details key={question.en}><summary>{question[locale]}<Plus size={18} aria-hidden /></summary><p>{answer[locale]}</p></details>)}</div>
    </section>

    <section className="home-final page-shell" aria-labelledby="home-final-title">
      <h2 id="home-final-title">{t('เริ่มตั้งค่า Prism สำหรับชุมชนของคุณ', 'Set up Prism for your server')}</h2>
      <div className="home-actions">{invite}<a href={href('/docs')} className="button"><BookOpen size={17} aria-hidden />{t('คู่มือเริ่มต้น', 'Getting started')}</a></div>
    </section>
  </main>
}

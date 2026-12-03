import Image from 'next/image'
import Link from 'next/link'
import { ArrowRight, BookOpen, LayoutDashboard, UserPlus } from 'lucide-react'
import { getLocale, localize, localizePath } from '@/lib/i18n'
import { questions } from '@/lib/product'
import { siteUrl } from '@/lib/site-metadata'
import { previewDashboard } from '@/lib/dashboard/preview'
import { HomeMusicPlayer } from '@/components/home/home-music-player'
import { DiscordPreview } from '@/components/home/discord-preview'
import { FeatureGrid } from '@/components/product/feature-grid'
import { ProductShowcase } from '@/components/product/showcase'
import { LiveMetrics } from '@/components/product/live-metrics'
import { cardPool } from '@/components/cards/catalog'
import { commands } from '@/components/commands/catalog'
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
  return <main className="home home-minimal product-home">
    <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(website).replace(/</g, '\\u003c') }} />
    <section className="prism-hero page-shell" aria-labelledby="home-title">
      <div className="prism-hero-copy">
        <p className="prism-kicker"><span className="prism-kicker-mark" aria-hidden />{t('บอทสำหรับชุมชน DISCORD', 'A BOT FOR DISCORD COMMUNITIES')}</p>
        <h1 id="home-title">{t('ดูแลชุมชน Discord', 'Run your Discord')} <span>{t('จากที่เดียว', 'community.')}</span></h1>
        <p className="prism-intro">{t('จัดการเซิร์ฟเวอร์ ตั้งแจ้งเตือนไลฟ์ Twitch และลองใช้เครื่องมือเพลง จัดห้อง และทิกเก็ต', 'Manage your server from one dashboard, set up Twitch alerts, and explore tools for music, channels, and support.')}</p>
        <div className="prism-actions">{invite}<a href={href('/dashboard')} className="button"><LayoutDashboard size={17} aria-hidden />{t('เปิดแดชบอร์ด', 'Open Dashboard')}</a></div>
      </div>
      <div className="prism-hero-art" aria-hidden="true"><Image unoptimized src="/brand/prism-original.png" alt="" width="1280" height="1004" className="prism-hero-image" fetchPriority="high" decoding="async" /></div>
    </section>
    <div className="page-shell"><LiveMetrics cards={cardPool.length} docs={commands.length} /></div>
    <section className="page-shell product-section" aria-labelledby="features-title">
      <div className="product-section-heading"><h2 id="features-title">{t('เครื่องมือสำหรับเซิร์ฟเวอร์', 'Tools for your server')}</h2><a href={href('/features')} className="prism-text-link">{t('ดูทุกฟีเจอร์', 'All features')} <ArrowRight size={16} aria-hidden /></a></div>
      <FeatureGrid locale={locale} />
    </section>
    <section className="page-shell product-section" id="music-player" aria-labelledby="home-music-title">
      <div className="product-section-heading"><div><h2 id="home-music-title">Prism Sound Lab</h2><p>Play three original tracks right here.</p></div><Link className="prism-text-link" href="/docs/music">Discord music guide <ArrowRight size={16} aria-hidden /></Link></div>
      <HomeMusicPlayer />
    </section>
    <section className="page-shell product-section" aria-labelledby="dashboard-title">
      <div className="product-section-heading"><div><h2 id="dashboard-title">{t('ลองใช้แดชบอร์ด Prism', 'Explore the Prism dashboard')}</h2><p>{t('สลับมุมมองและลองปรับการตั้งค่าในตัวอย่างแบบโต้ตอบ', 'Switch views and try settings in an interactive preview.')}</p></div><a href={href('/dashboard')} className="prism-text-link">{t('เปิดแดชบอร์ด', 'Open Dashboard')} <ArrowRight size={16} aria-hidden /></a></div>
      {stats && settings && <ProductShowcase stats={stats} settings={settings} guildId={demoGuildId} />}
    </section>
    <section className="page-shell prism-preview-section" aria-labelledby="community-title">
      <div className="prism-preview-copy"><h2 id="community-title">{t('Prism ในชุมชน Discord', 'Prism in your community')}</h2>
        <p>{t('ดูตัวอย่างการใช้งานใน Discord หรือหาคำตอบและติดต่อทีม Prism', 'See what Prism looks like inside Discord, or find answers and reach the Prism team.')}</p>
        {support ? <DiscordSupportLink href={support} className="button">{t('เข้าร่วมชุมชน', 'Join the community')}</DiscordSupportLink> : <a href={href('/docs/support')} className="button">{t('ศูนย์ช่วยเหลือ', 'Support center')}</a>}
      </div><div className="prism-discord-frame"><DiscordPreview locale={locale} /></div>
    </section>
    <section className="page-shell product-section" aria-labelledby="homepage-faq">
      <div className="product-section-heading"><h2 id="homepage-faq">{t('คำถามที่พบบ่อย', 'Frequently asked questions')}</h2><a className="prism-text-link" href={href('/faq')}>{t('ดู FAQ ทั้งหมด', 'See all FAQs')} <ArrowRight size={16} aria-hidden /></a></div>
      <div className="product-questions">{questions.map(([question, answer]) => <details key={question.en}><summary>{question[locale]}</summary><p>{answer[locale]}</p></details>)}</div>
    </section>
    <section className="page-shell prism-final"><h2>{t('เริ่มตั้งค่า Prism สำหรับชุมชนของคุณ', 'Set up Prism for your community')}</h2><div className="product-cta-row">{invite}<a href={href('/docs')} className="button"><BookOpen size={17} aria-hidden />{t('คู่มือเริ่มต้น', 'Getting started')}</a></div></section>
  </main>
}

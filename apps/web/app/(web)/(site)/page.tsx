import Image from 'next/image'
import type { ReactNode } from 'react'
import { ArrowRight, BookOpen, LayoutDashboard, LifeBuoy, Plus, UserPlus } from 'lucide-react'
import { AvailabilityBadge } from '@/components/product/availability'
import type { Availability } from '@/lib/product'
import { getLocale, localize, localizePath } from '@/lib/i18n'
import { siteUrl } from '@/lib/site-metadata'
import { previewDashboard } from '@/lib/dashboard/preview'
import { readSupportInvite } from '@/lib/discord/support-invite'
import { HomeMusicPlayer } from '@/components/home/home-music-player'
import { DiscordPreview } from '@/components/home/discord-preview'
import { ProductShowcase } from '@/components/product/showcase'
import { DiscordSupportLink } from '@/components/shell/discord-support-link'

export default function Home() {
  const locale = getLocale()
  const t = (th: string, en: string) => localize(locale, th, en)
  const href = (path: string) => localizePath(path, locale)
  const website = { '@context': 'https://schema.org', '@type': 'WebSite', name: 'Prism', url: new URL(href('/'), siteUrl).href, inLanguage: locale }
  const demoGuildId = '1100000000000000001'
  const { stats, settings, selectedGuild } = previewDashboard(demoGuildId, null, locale)
  const support = readSupportInvite()
  const invite = <a href={href('/invite')} className="button button-primary"><UserPlus size={17} aria-hidden />{t('เพิ่มใน Discord', 'Add to Discord')}</a>
  const more = (path: string, label: string) => <a href={href(path)} className="home-link">{label}<ArrowRight size={16} aria-hidden /></a>
  const link = (path: string, label: string) => <a href={href(path)}>{label}</a>
  const questions: [string, ReactNode][] = [
    [t('Prism คืออะไร?', 'What is Prism?'), t('บอท Discord สำหรับเซิร์ฟเวอร์ชุมชน มีแจ้งเตือนไลฟ์ เพลงในห้องเสียง การ์ดสะสม จัดห้อง และทิกเก็ตช่วยเหลือ ตั้งค่าได้จากแดชบอร์ดบนเว็บ บางฟีเจอร์ยังเป็นเบต้าหรืออยู่ระหว่างพัฒนา ดูสถานะได้ที่หน้าฟีเจอร์', 'A Discord bot for community servers, with live alerts, voice music, a card collection, room setup and support tickets that you set up from a web dashboard. Some of these are in beta or still in development; the features page marks which.')],
    [t('ต้องให้สิทธิ์ Administrator ไหม?', 'Does Prism need Administrator?'), <>{t('ไม่ต้อง ใบเชิญขอเฉพาะสิทธิ์ที่ฟีเจอร์ใช้ เช่น ส่งข้อความ เข้าห้องเสียง และจัดการห้องกับบทบาท และ Discord จะแสดงทุกสิทธิ์ให้ตรวจก่อนอนุญาต ดูคำอธิบายแต่ละสิทธิ์ได้ที่', 'No. The invite asks only for what Prism’s features use, such as sending messages, joining voice channels, and managing channels and roles, and Discord lists every permission before you approve. The')} {link('/faq#bot-permissions', t('หน้าคำถามที่พบบ่อย', 'FAQ page'))}{t('', ' explains each one.')}</>],
    [t('ลองก่อนติดตั้งได้ไหม?', 'Can I try it before installing?'), <>{t('ได้ Sound Lab และตัวอย่างแดชบอร์ดในหน้านี้ใช้ข้อมูลจำลอง ส่วน', 'Yes. The Sound Lab and dashboard preview on this page run on sample data, and the')} {link('/demo', t('หน้าเดโม', 'demo page'))} {t('มีมินิเกม สุ่มการ์ด และเทมเพลตจัดห้องให้ลองเพิ่ม โดยไม่ต้องเข้าสู่ระบบ Discord', 'adds mini-games, card draws and room templates. None of it needs a Discord login.')}</>],
    [t('Prism ใช้ฟรีไหม?', 'Is Prism free?'), <>{t('แผน Free มีฟีเจอร์หลักเมื่อเปิดให้บริการ ส่วน Prism Pro และรางวัลจากการโหวตอยู่ในแผน และยังไม่ได้กำหนดขีดจำกัดของแต่ละแผน ดู', 'The Free plan includes the core features as they become available. Prism Pro and voting rewards are planned, and their limits haven’t been decided yet. See')} {link('/plans', t('แผนการใช้งาน', 'plans'))}{t('', '.')}</>],
  ]
  const standouts: [string, string, Availability | null][] = [
    [t('บอทเพลง', 'Music bot'), t('เปิดเพลงในห้องเสียงจาก SoundCloud หรือคลังเพลงของเซิร์ฟเวอร์', 'Play music in voice from SoundCloud or your server’s own library.'), 'beta'],
    [t('แจ้งเตือนไลฟ์ TikTok', 'TikTok LIVE alerts'), t('แจ้งทันทีเมื่อเริ่มไลฟ์บน TikTok, Twitch และ YouTube', 'Instant go-live posts for TikTok, Twitch and YouTube.'), 'beta'],
    [t('การ์ดสะสมและกาชา', 'Card collecting'), t('สุ่มการ์ดใน Discord โดยเปิดอัตราสุ่มให้ดูบนเว็บ', 'Draw cards in Discord, with every drop rate public on the web.'), 'available'],
    [t('เลเวลและรางวัล', 'Levels and rewards'), t('สมาชิกเก็บ XP จากการคุย เลเวลอัปแล้วได้ยศอัตโนมัติ', 'Members earn XP by chatting and unlock roles as they level up.'), 'beta'],
    [t('กิฟอะเวย์ โพล และอีเวนต์', 'Giveaways, polls and events'), t('จัดกิจกรรมให้ชุมชนคึกคักได้จากแดชบอร์ด', 'Run the things that keep a server lively, straight from the dashboard.'), 'beta'],
    [t('คำสั่งและตอบกลับอัตโนมัติ', 'Custom commands'), t('สร้างคำสั่งของเซิร์ฟเวอร์เอง และตั้งให้บอทตอบเมื่อเจอคำที่กำหนด', 'Make your own server commands and auto-replies to chosen words.'), 'beta'],
  ]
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

    <section className="home-section home-why page-shell" aria-labelledby="why-title">
      <header className="home-why-head">
        <p className="home-kicker">{t('ทำไมต้อง Prism', 'Why Prism')}</p>
        <h2 id="why-title">{t('6 เหตุผลที่ควรใช้ Prism', 'Six reasons to add Prism')}</h2>
        <p>{t('ใช้ได้ทั้งภาษาไทยและอังกฤษ และตั้งค่าทุกอย่างได้จากเว็บ ไม่ต้องจำคำสั่ง', 'In Thai and English, and set up entirely from the web. No commands to memorize.')}</p>
      </header>
      <ol className="home-why-list">{standouts.map(([title, text, status], i) => <li key={title}>
        <span className="home-why-num" aria-hidden>{String(i + 1).padStart(2, '0')}</span>
        <h3>{title}{status && <AvailabilityBadge status={status} locale={locale} />}</h3>
        <p>{text}</p>
      </li>)}</ol>
      {more('/features', t('ดูฟีเจอร์ทั้งหมด', 'See every feature'))}
    </section>

    <section className="home-section page-shell" id="music-player" aria-labelledby="home-music-title">
      <header className="home-heading"><h2 id="home-music-title">Prism Sound Lab</h2>{more('/docs/music', t('คู่มือเพลง', 'Music guide'))}</header>
      <HomeMusicPlayer />
    </section>

    {stats && settings && <section className="home-section page-shell" aria-labelledby="dashboard-title">
      <header className="home-heading">
        <div><h2 id="dashboard-title">{t('ลองใช้แดชบอร์ด Prism', 'Explore the Prism dashboard')}</h2><p>{t('ข้อมูลตัวอย่างจากเซิร์ฟเวอร์จำลอง ลองสลับแท็บและแก้การตั้งค่าได้', 'Sample data from a demo server. Switch tabs and try the settings.')}</p></div>
        {more('/dashboard', t('เปิดแดชบอร์ด', 'Open Dashboard'))}
      </header>
      <ProductShowcase stats={stats} settings={settings} guildId={demoGuildId} serverName={selectedGuild?.name ?? 'Prism'} />
    </section>}

    <section className="home-section home-split page-shell" aria-labelledby="community-title">
      <div className="home-split-copy">
        <h2 id="community-title">{t('Prism ในชุมชนของคุณ', 'Prism in your community')}</h2>
        <p>{t('แจ้งเตือนไลฟ์และการ์ดเพลงโพสต์ลงห้องของคุณโดยตรง มีคำถามหรือไอเดีย คุยกับทีม Prism ได้เลย', 'Live alerts and music cards post straight into your channels. Questions or ideas? Talk to the Prism team.')}</p>
        {support ? <DiscordSupportLink href={support} className="button">{t('เข้าร่วมชุมชน', 'Join the community')}</DiscordSupportLink> : <a href={href('/docs/support')} className="button"><LifeBuoy size={17} aria-hidden />{t('ศูนย์ช่วยเหลือ', 'Support center')}</a>}
      </div>
      <DiscordPreview locale={locale} />
    </section>

    <section className="home-section home-split page-shell" aria-labelledby="home-faq-title">
      <div className="home-split-copy">
        <h2 id="home-faq-title">{t('คำถามที่พบบ่อย', 'Frequently asked questions')}</h2>
        {more('/faq', t('ดู FAQ ทั้งหมด', 'See all FAQs'))}
      </div>
      <div className="home-faq">{questions.map(([question, answer]) => <details key={question}><summary>{question}<Plus size={18} aria-hidden /></summary><p>{answer}</p></details>)}</div>
    </section>

    <section className="home-final page-shell" aria-labelledby="home-final-title">
      <h2 id="home-final-title">{t('เริ่มตั้งค่า Prism สำหรับเซิร์ฟเวอร์ของคุณ', 'Set up Prism for your server')}</h2>
      <div className="home-actions">{invite}<a href={href('/docs')} className="button"><BookOpen size={17} aria-hidden />{t('คู่มือเริ่มต้น', 'Getting started')}</a></div>
    </section>
  </main>
}

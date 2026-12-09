import Link from '@/components/i18n/link'
import { getLocale } from '@/lib/site-locale'
import { localize, localizePath } from '@/lib/i18n'
import { siteUrl } from '@/lib/site-metadata'
import { FuiHero } from '@/components/fui/hero'
import { SoundRing } from '@/components/fui/sound-ring'
import { previewDashboard } from '@/lib/dashboard/preview'
import { readSupportInvite } from '@/lib/discord/support-invite'
import { DiscordSupportLink } from '@/components/shell/discord-support-link'

/* Layout and copy follow docs/previews/prism-fui-concept.html (HOME), plus the earlier home's dashboard demo and community sections in the same style. */
export default async function Home() {
  const locale = await getLocale()
  const t = (th: string, en: string) => localize(locale, th, en)
  const website = { '@context': 'https://schema.org', '@type': 'WebSite', name: 'Prism', url: new URL(localizePath('/', locale), siteUrl).href, inLanguage: locale }

  const why: [string, string, 'Beta' | 'Available'][] = [
    [t('บอทเพลง', 'Music bot'), t('เปิดเพลงในห้องเสียงจากชื่อเพลง หรือลิงก์ YouTube, Spotify, Apple Music, SoundCloud', 'Play music in voice by song name, or from a YouTube, Spotify, Apple Music or SoundCloud link.'), 'Beta'],
    [t('แจ้งเตือนไลฟ์', 'Live alerts'), t('โพสต์ลงห้อง Discord เมื่อเริ่มไลฟ์บน Twitch, YouTube หรือ TikTok', 'Post to Discord when you go live on Twitch, YouTube or TikTok.'), 'Beta'],
    [t('การ์ดสะสมและกาชา', 'Card collecting'), t('สุ่มการ์ดใน Discord โดยเปิดอัตราสุ่มให้ดูบนเว็บ', 'Draw cards in Discord, with every drop rate public on the web.'), 'Available'],
    [t('เลเวลและรางวัล', 'Levels and rewards'), t('สมาชิกเก็บ XP จากการคุย เลเวลอัปแล้วได้ยศอัตโนมัติ', 'Members earn XP by chatting and unlock roles as they level up.'), 'Beta'],
    [t('กิฟอะเวย์ โพล และอีเวนต์', 'Giveaways, polls and events'), t('จัดกิจกรรมให้ชุมชนคึกคักได้จากแดชบอร์ด', 'Run the things that keep a server lively, straight from the dashboard.'), 'Beta'],
    [t('คำสั่งและตอบกลับอัตโนมัติ', 'Custom commands'), t('สร้างคำสั่งของเซิร์ฟเวอร์เอง และตั้งให้บอทตอบเมื่อเจอคำที่กำหนด', 'Make your own server commands and auto-replies to chosen words.'), 'Beta'],
  ]
  const qa: [string, string][] = [
    [t('Prism คืออะไร?', 'What is Prism?'), t('บอท Discord สำหรับเซิร์ฟเวอร์ชุมชน มีแจ้งเตือนไลฟ์ เพลงในห้องเสียง การ์ดสะสม จัดห้อง และทิกเก็ตช่วยเหลือ ตั้งค่าได้จากแดชบอร์ดบนเว็บ บางฟีเจอร์ยังเป็นเบต้าหรืออยู่ระหว่างพัฒนา', 'A Discord bot for community servers, with live alerts, voice music, a card collection, room setup and support tickets that you set up from a web dashboard. Some of these are in beta or still in development.')],
    [t('ต้องให้สิทธิ์ Administrator ไหม?', 'Does Prism need Administrator?'), t('ไม่ต้อง ใบเชิญขอเฉพาะสิทธิ์ที่ฟีเจอร์ใช้ และ Discord จะแสดงทุกสิทธิ์ให้ตรวจก่อนอนุญาต', 'No. The invite asks only for what Prism’s features use, and Discord lists every permission before you approve.')],
    [t('ลองก่อนติดตั้งได้ไหม?', 'Can I try it before installing?'), t('ได้ Sound Lab ในหน้านี้ใช้ข้อมูลตัวอย่าง ลองได้โดยไม่ต้องเข้าสู่ระบบ Discord', 'Yes. The Sound Lab on this page runs on sample data. None of it needs a Discord login.')],
    [t('Prism ใช้ฟรีไหม?', 'Is Prism free?'), t('แผน Free มีฟีเจอร์หลักเมื่อเปิดให้บริการ ส่วน Prism Pro อยู่ในแผนและยังไม่ได้กำหนดขีดจำกัด', 'The Free plan includes the core features as they become available. Prism Pro is planned, and its limits haven’t been decided yet.')],
  ]

  const demo = previewDashboard('1100000000000000001', null, locale)
  const stats = demo.stats
  const number = new Intl.NumberFormat(locale)
  const clock = new Intl.DateTimeFormat(locale, { timeStyle: 'short', timeZone: 'Asia/Bangkok' })
  const kpis: [string, string | undefined][] = [
    [t('สมาชิกที่มี XP', 'MEMBERS WITH XP'), stats?.membersWithXp], [t('ทิกเก็ตที่เปิดอยู่', 'OPEN TICKETS'), stats?.openTickets],
    [t('แจ้งเตือนไลฟ์', 'LIVE ALERTS'), stats?.activeAlerts], [t('กระเป๋าเครดิต', 'CREDIT WALLETS'), stats?.wallets],
  ]
  const support = readSupportInvite()

  return <div>
    <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(website).replace(/</g, '\\u003c') }} />
    <FuiHero text={{
      kicker: t('ระบบชุมชน DISCORD', 'DISCORD COMMUNITY SYSTEM'),
      title: t('ดูแลชุมชน Discord', 'Run your Discord'), titleAccent: t('จากที่เดียว', 'community.'),
      lead: t('Prism คือบอท Discord ที่ตั้งค่าและดูแลได้จากเบราว์เซอร์', 'Prism is a Discord bot you set up and run from the browser.'),
      add: t('เพิ่มใน Discord', 'Add to Discord'), dashboard: t('เปิดแดชบอร์ด', 'Open Dashboard'), skip: t('ข้าม', 'Skip'),
      quick: { music: t('เพลงในห้องเสียง', 'Voice music'), alerts: t('แจ้งเตือนไลฟ์', 'Live alerts'), cards: t('การ์ดสะสม', 'Card drops') },
      scroll: t('เลื่อนลง', 'SCROLL DOWN'),
    }} />

    <section className="band" aria-labelledby="wt">
      <div className="wrap">
        <div className="head"><div><p className="m">WHY PRISM // 06</p><h2 id="wt">{t('6 เหตุผลที่ควรใช้', 'Six reasons to add')} <span>Prism</span></h2></div><Link className="more" href="/features">{t('ดูฟีเจอร์ทั้งหมด', 'See every feature')} →</Link></div>
        <ol className="why">{why.map(([title, text, status], i) => (
          <li key={title}><div className="n"><b>{String(i + 1).padStart(2, '0')}</b><span className={`chip${status === 'Available' ? ' ok' : ''}`}><i />{status === 'Available' ? t('พร้อมใช้', 'Available') : t('เบต้า', 'Beta')}</span></div><h3>{title}</h3><p>{text}</p></li>
        ))}</ol>
      </div>
    </section>

    <section className="band" aria-labelledby="lt">
      <div className="wrap">
        <div className="head"><div><p className="m">PRISM SOUND LAB // VOICE</p><h2 id="lt">Prism <span>Sound Lab</span></h2></div><Link className="more" href="/docs/music">{t('คู่มือเพลง', 'Music guide')} →</Link></div>
        <div className="lab">
          <div className="panel"><div className="hd m"><span>SPECTRUM // <b>LIVE</b></span><span>48 kHz · VOL 72%</span></div>
            <SoundRing pauseLabel={t('หยุดภาพเสียง', 'Pause visualizer')} playLabel={t('เล่นภาพเสียง', 'Play visualizer')} /></div>
          <div className="panel"><div className="hd m"><span>NOW PLAYING · #lounge</span><span>QUEUE 03</span></div>
            <div className="np">
              <div><h3>Midnight Signal</h3><p className="note" style={{ fontSize: 15, color: 'var(--dim)' }}>{t('ขอโดย mira · จากลิงก์ SoundCloud', 'Requested by mira · from a SoundCloud link')}</p></div>
              <div className="prog m"><span>01:42</span><div className="rail"><i /></div><span>04:31</span></div>
              <ul className="q"><li><span className="m">02</span><span>Glass Horizon</span><span>03:58</span></li><li><span className="m">03</span><span>Low Orbit</span><span>05:12</span></li><li><span className="m">04</span><span>Afterglow Tape</span><span>02:47</span></li></ul>
              <div className="cmdz"><code>/play</code><code>/queue</code><code>/skip</code><code>/volume</code><code>/join</code><code>/leave</code></div>
              <p className="note">{t('เพลงและผู้ฟังเป็นข้อมูลตัวอย่าง', 'Tracks and listeners are sample data.')}</p>
            </div></div>
        </div>
      </div>
    </section>

    {stats && <section className="band" aria-labelledby="dt">
      <div className="wrap">
        <div className="head"><div><p className="m">DASHBOARD // SAMPLE SERVER</p><h2 id="dt">{t('ลองดู', 'Explore the')} <span>{t('แดชบอร์ด Prism', 'Prism dashboard')}</span></h2></div><Link className="more" href="/dashboard">{t('เปิดแดชบอร์ด', 'Open Dashboard')} →</Link></div>
        <div className="k4">{kpis.map(([label, value]) => (
          <div key={label} className="panel kpi"><span className="m">{label}</span><b>{number.format(Number(value ?? 0))}</b><span className="d">{t('ข้อมูลตัวอย่าง', 'sample data')}</span></div>
        ))}</div>
        <div className="g2 al fui-demo">
          <div className="panel"><div className="hd m"><span>{t('กิจกรรมล่าสุด', 'RECENT ACTIVITY')}</span><span className="chip">{t('ตัวอย่าง', 'Sample')}</span></div>
            <ul className="log">{stats.activity.map(entry => <li key={entry.id}><span>{clock.format(new Date(entry.createdAt))}</span><span>{entry.label}</span></li>)}</ul></div>
          <div className="panel fui-demo-side"><div className="hd m"><span>{t('ตั้งค่าได้จากเว็บ', 'SET UP FROM THE WEB')}</span></div>
            <ul className="fui-ticks">{[t('เพลงและห้องเสียง', 'Music and voice'), t('ทิกเก็ตช่วยเหลือและประวัติ', 'Support tickets and transcripts'), t('แจ้งเตือนไลฟ์ Twitch, YouTube, TikTok', 'Twitch, YouTube and TikTok alerts'), t('เลเวล ยศ และข้อความต้อนรับ', 'Levels, roles and welcome messages')].map(item => <li key={item}><svg aria-hidden="true"><use href="#i-ok" /></svg>{item}</li>)}</ul>
            <Link className="btn" href="/dashboard">{t('เลือกเซิร์ฟเวอร์ของคุณ', 'Pick your server')} →</Link></div>
        </div>
      </div>
    </section>}

    <section className="band" aria-labelledby="ct2">
      <div className="wrap split">
        <div><p className="m">IN YOUR CHANNELS</p><h2 id="ct2">Prism <span className="fui-keep">{t('ในชุมชนของคุณ', 'in your community')}</span></h2>
          <p className="fui-copy">{t('แจ้งเตือนไลฟ์และการ์ดเพลงโพสต์ลงห้องของคุณโดยตรง มีคำถามหรือไอเดีย คุยกับทีม Prism ได้เลย', 'Live alerts and music cards post straight into your channels. Questions or ideas? Talk to the Prism team.')}</p>
          {support ? <DiscordSupportLink href={support} className="btn">{t('เข้าร่วมชุมชน', 'Join the community')}</DiscordSupportLink> : <Link className="btn" href="/docs/support">{t('ศูนย์ช่วยเหลือ', 'Support center')}</Link>}</div>
        <div className="panel"><div className="hd m"><span># prism-hub</span><span className="chip">{t('ตัวอย่าง', 'Sample')}</span></div>
          <div className="dmsg"><span className="dav" /><div><b>Prism</b> <span className="dbot">APP</span> <span className="dmf">19:02</span>
            <p>{t('มีนาเริ่มไลฟ์แล้ว', 'Mina just went live')}</p>
            <div className="demb"><b>{t('คืนนี้ฟังเพลงและคุยกับคนในเซิร์ฟเวอร์', 'Late-night music and chat with the server')}</b><p>Twitch · {t('หมวด Music', 'Category Music')}</p><span className="dmf">twitch.tv/mina</span></div></div></div>
          <div className="dmsg"><span className="dav" /><div><b>Prism</b> <span className="dbot">APP</span> <span className="dmf">19:05 · /play</span>
            <div className="demb fui-demb-music"><b>{t('กำลังเล่น', 'Now playing')} · Afterglow</b><p>{t('ขอโดย mira · คิวถัดไป 2 เพลง', 'Requested by mira · 2 more in queue')}</p><div className="prog m"><span>1:24</span><div className="rail"><i /></div><span>3:18</span></div></div></div></div>
        </div>
      </div>
    </section>

    <section className="band" aria-labelledby="ft">
      <div className="wrap split">
        <div><p className="m">QUERY LOG</p><h2 id="ft">{t('คำถาม', 'Frequently asked')} <span>{t('ที่พบบ่อย', 'questions')}</span></h2><Link className="more" href="/faq">{t('ดู FAQ ทั้งหมด', 'See all FAQs')} →</Link></div>
        <div>{qa.map(([q, a], i) => (
          <details key={q} open={i === 0}><summary><span className="i">Q.0{i + 1}</span><span>{q}</span><span className="x" aria-hidden="true">+</span></summary><p>{a}</p></details>
        ))}</div>
      </div>
    </section>

    <section className="cta" aria-labelledby="ct">
      <div className="wrap">
        <p className="m">READY // AWAITING INVITE</p>
        <h2 id="ct">{t('เริ่มตั้งค่า Prism', 'Set up Prism for')} <span>{t('สำหรับเซิร์ฟเวอร์ของคุณ', 'your server')}</span></h2>
        <div className="acts"><Link className="btn pri" href="/invite"><svg><use href="#i-add" /></svg>{t('เพิ่มใน Discord', 'Add to Discord')}</Link><Link className="btn" href="/docs">{t('คู่มือเริ่มต้น', 'Getting started')}</Link></div>
      </div>
    </section>
  </div>
}

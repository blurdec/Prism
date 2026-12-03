import { getLocale, localize, localizePath } from '@/lib/i18n'
import { pageMetadata } from '@/lib/site-metadata'

import { readSupportInvite } from '@/lib/discord/support-invite'
import { DiscordSupportLink } from '@/components/shell/discord-support-link'

export function generateMetadata() {
  const locale = getLocale()
  return pageMetadata({ title: localize(locale, 'คู่มือ Prism', 'Prism documentation'), description: localize(locale, 'วิธีติดตั้งและช่องทางช่วยเหลือ', 'Installation, setup, changelog, roadmap, and support.'), path: '/docs', locale })
}

export default function DocsPage() {
  const locale = getLocale()
  const t = (th: string, en: string) => localize(locale, th, en)
  const href = (path: string) => localizePath(path, locale)
  const support = readSupportInvite()
  const entries = [
    ['getting-started', t('เริ่มต้นใช้งาน', 'Getting started')],
    ['setup', t('คู่มือตั้งค่า', 'Setup guides')],
    ['changelog', t('ประวัติการเปลี่ยนแปลง', 'Changelog')],
    ['roadmap', t('แผนพัฒนา', 'Roadmap')],
    ['support', t('ศูนย์ช่วยเหลือ', 'Support center')],
    ['security', t('ความเป็นส่วนตัวและความปลอดภัย', 'Privacy & security')],
  ] as const
  const link = (path: string, th: string, en: string) => <a className="button" href={href(path)}>{t(th, en)}</a>
  return <main className="page-shell product-page">
    <header className="product-page-header"><h1>{t('คู่มือ Prism', 'Prism documentation')}</h1><p>{t('ติดตั้งบอท เชื่อมแดชบอร์ด และดูสิ่งที่กำลังพัฒนา', 'Install the bot, connect your dashboard, and see what is in development.')}</p></header>
    <div className="product-docs">
      <nav aria-label={t('หัวข้อคู่มือ', 'Documentation sections')}>{entries.map(([id,label]) => <a key={id} href={'#'+id}>{label}</a>)}</nav>
      <div className="product-docs-content">
        <section id="getting-started"><h2>{entries[0][1]}</h2><ol>
          <li>{t('เปิดลิงก์เชิญ Prism แล้วเลือกเซิร์ฟเวอร์ที่คุณมีสิทธิ์ Manage Server', 'Open the Prism invite and choose a server where you have Manage Server.')}</li>
          <li>{t('ตรวจสิทธิ์ที่ Discord แสดงก่อนอนุญาต', 'Review the permissions shown by Discord before authorizing.')}</li>
          <li>{t('ลงชื่อเข้าด้วย Discord จากแดชบอร์ด แล้วเลือกเซิร์ฟเวอร์ของคุณ', 'Sign in with Discord from the dashboard and select your server.')}</li>
        </ol><div className="product-cta-row">{link('/invite','เพิ่มใน Discord','Add to Discord')}{link('/dashboard','เปิดแดชบอร์ด','Open Dashboard')}</div></section>
        <section id="setup"><h2>{entries[1][1]}</h2>
          <article id="twitch"><h3>{t('แจ้งเตือนไลฟ์', 'Live alerts')}</h3><p>{t('ในแดชบอร์ด เลือก Twitch, YouTube หรือ TikTok แล้วกำหนดบัญชี ห้อง Discord และข้อความของแต่ละแพลตฟอร์ม เพิ่มได้สูงสุด 5 บัญชีต่อแพลตฟอร์มต่อเซิร์ฟเวอร์ และเปิดใช้พร้อมกันได้เมื่อผู้ดูแลระบบเชื่อมต่อบริการแล้ว', 'In your server dashboard, choose Twitch, YouTube, or TikTok and set a separate account, Discord channel, and message. You can set up to five accounts per platform per server and enable them once the host connects the services.')}</p><p>{t('YouTube ใช้รหัสช่องที่ขึ้นต้นด้วย UC และตรวจตามรอบ TikTok LIVE ต้องมีตัวเชื่อมต่อที่ได้รับอนุญาต', 'YouTube polls for live broadcasts using a channel ID starting with UC. TikTok LIVE requires an authorized connector.')}</p></article>
          <article><h3>{t('เพลงในห้องเสียง', 'Voice music')}</h3><p>{t('ติดตั้ง Voice Worker บนโฮสต์ที่เปิดค้างได้ จัดคลังเสียง Ogg/Opus ให้สิทธิ์ Connect และ Speak แล้วใช้ !prism list', 'Run the Voice Worker and Lavalink on a persistent host, grant Connect and Speak, then use !prism play from a voice channel.')}</p><a className="prism-text-link" href="https://github.com/blurdec/Prism/tree/main/apps/voice-worker">Voice Worker</a></article>
          {link('/commands','คำสั่งและสิทธิ์','Commands and permissions')}
        </section>
        <section id="changelog"><h2>{entries[2][1]}</h2><p>{t('ปรับหน้าแรก แดชบอร์ดตัวอย่าง สถานะฟีเจอร์ คู่มือคำสั่ง และหน้าแผนใช้งาน', 'Updated the homepage, interactive dashboard preview, availability labels, command guide, and plans page.')}</p><a href="https://github.com/blurdec/Prism/commits/main/" className="prism-text-link">{t('ดูประวัติบน GitHub', 'View changes on GitHub')}</a></section>
        <section id="roadmap"><h2>{entries[3][1]}</h2><ul><li>{t('ห้องเสียงส่วนตัวและการจัดห้องตามธีม', 'Private voice rooms and channel templates')}</li><li>{t('ทิกเก็ตและระบบเก็บประวัติ', 'Discord tickets and transcript retention')}</li><li>{t('เครดิตและคลังการ์ดใน Discord', 'Credits and persistent card collections in Discord')}</li></ul>{link('/features','ดูสถานะฟีเจอร์','Check feature availability')}</section>
        <section id="support"><h2>{entries[4][1]}</h2><p>{t('หากบอทไม่ตอบ ให้ตรวจสถานะระบบ สิทธิ์ในห้อง และการลงทะเบียนคำสั่ง', 'If the bot is not responding, check service status, channel permissions, and command registration.')}</p><div className="product-cta-row">
          {link('/status','สถานะระบบ','Live system status')}{link('/faq','คำถามที่พบบ่อย','FAQ')}{support && <DiscordSupportLink href={support} className="button">{t('ชุมชนช่วยเหลือ', 'Support Discord')}</DiscordSupportLink>}
          <a className="button" href="https://github.com/blurdec/Prism/issues">{t('แจ้งปัญหาบน GitHub', 'Report an issue')}</a>
        </div></section>
        <section id="security"><h2>{entries[5][1]}</h2><p>{t('การเข้าสู่ระบบใช้ Discord OAuth และตรวจสิทธิ์จัดการเซิร์ฟเวอร์ฝั่งเซิร์ฟเวอร์ เก็บ Bot Token และข้อมูลส่วนตัวให้พ้นจากรายงานปัญหาสาธารณะ', 'Sign-in uses Discord OAuth and the dashboard verifies server access on the server side. Keep bot tokens and personal data out of public issue reports.')}</p>
          <div className="product-cta-row">{link('/privacy','นโยบายความเป็นส่วนตัว','Privacy policy')}{link('/faq#bot-permissions','สิทธิ์ของบอท','Bot permissions')}</div>
        </section>
      </div>
    </div>
  </main>
}

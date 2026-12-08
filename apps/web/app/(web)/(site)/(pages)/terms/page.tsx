import Link from '@/components/i18n/link'
import { getLocale } from '@/lib/site-locale'
import { localize } from '@/lib/i18n'
import { pageMetadata } from '@/lib/site-metadata'
import { accentTitle } from '@/components/fui/accent-title'

const copy = {
  th: {
    title: 'ข้อกำหนดการใช้บริการ',
    description: 'ข้อกำหนดสำหรับการใช้เว็บไซต์ บอท Discord เครดิตและไอเทมเสมือน รวมถึงโหมดทดลองของ Prism',
    intro: 'ข้อกำหนดนี้ใช้กับเว็บไซต์และบอท Discord ของ Prism ครอบคลุมการเข้าสู่ระบบ การจัดการเซิร์ฟเวอร์ และการใช้โหมดทดลอง',
    accountTitle: 'บัญชี Discord และสิทธิ์จัดการเซิร์ฟเวอร์',
    account: 'การลงชื่อเข้าใช้และการติดตั้งบอทใช้บัญชี Discord โปรดติดตั้งและจัดการ Prism เฉพาะในเซิร์ฟเวอร์ที่คุณได้รับอนุญาต ให้สิทธิ์บอทเท่าที่ฟีเจอร์ที่เปิดใช้ต้องการ และปฏิบัติตามกฎของเซิร์ฟเวอร์กับ',
    discordTerms: 'ข้อกำหนดของ Discord',
    featuresTitle: 'บริการจริงและโหมดทดลอง',
    features: 'ฟีเจอร์ที่ระบุว่าเป็นตัวอย่างหรือพรีวิวใช้ข้อมูลจำลอง การลองเล่นเพลง สุ่มการ์ด หรือเปลี่ยนการตั้งค่าในโหมดทดลองไม่มีผลต่อเซิร์ฟเวอร์ Discord จริง ความพร้อมของฟีเจอร์จริงขึ้นกับการติดตั้งบอท สิทธิ์ Discord และการเปิดใช้งานของเซิร์ฟเวอร์',
    creditsTitle: 'เครดิตและไอเทมเสมือน',
    credits: 'เครดิต Prism, Prism Dust, การ์ดสะสม และไอเทมเสมือนทุกประเภทมีไว้เพื่อความบันเทิงภายใน Prism เท่านั้น ห้ามซื้อหรือขายด้วยเงินจริง ห้ามแลกเปลี่ยนเป็นเงิน สินค้า หรือบริการภายนอก และห้ามถอนหรือแลกคืนเป็นเงินสด กาชาและมินิเกมในโหมดทดลองใช้เครดิตและไอเทมจำลอง',
    fairUseTitle: 'การใช้งานและการดูแลชุมชน',
    fairUse: 'ห้ามใช้ Prism เพื่อส่งสแปม คุกคาม เข้าถึงข้อมูลโดยไม่มีสิทธิ์ หรือรบกวนการทำงานของระบบ ผู้ดูแลเซิร์ฟเวอร์เป็นผู้กำหนดว่าบทบาทใดมีสิทธิ์ใช้คำสั่งและเข้าถึงทิกเก็ต โปรดเปิดเผยเนื้อหาทิกเก็ตเฉพาะกับผู้ที่เกี่ยวข้อง',
    privacyTitle: 'ข้อมูลและคำขอลบ',
    privacy: 'อ่านวิธีใช้ข้อมูลจาก Discord การจัดการคุกกี้ และแนวทางสำหรับ Transcript ใน',
    policy: 'นโยบายความเป็นส่วนตัว',
    request: 'วิธีขอเข้าถึง แก้ไข หรือลบข้อมูล',
  },
  en: {
    title: 'Terms of Service',
    description: 'Terms for using the Prism website, Discord bot, virtual credits and items, and demo features.',
    intro: 'These terms apply to the Prism website and Discord bot, including sign-in, server management, and demos.',
    accountTitle: 'Discord accounts and server permissions',
    account: 'Sign in and install the bot with a Discord account. Install and manage Prism only in servers where you have permission. Grant the permissions required by the features you enable, and follow the server rules and the',
    discordTerms: 'Discord Terms of Service',
    featuresTitle: 'Live features and demos',
    features: 'Features labeled as previews or demos use sample data. Playing music, drawing cards, and editing demo settings do not affect a real Discord server. Live feature availability depends on bot installation, Discord permissions, and the server’s settings.',
    creditsTitle: 'Credits and virtual items',
    credits: 'Prism credits, Prism Dust, collectible cards, and other virtual items are for entertainment within Prism. You may not buy or sell them for real money, exchange them for money or outside goods or services, withdraw them, or redeem them for cash. Demo card draws and mini-games use simulated credits and items.',
    fairUseTitle: 'Fair use and community moderation',
    fairUse: 'Do not use Prism to spam, harass, access data without permission, or disrupt the service. Server administrators decide which roles can use commands and access tickets. Share ticket content only with people authorized to see it.',
    privacyTitle: 'Data and deletion requests',
    privacy: 'See how Prism handles Discord data, cookies, and transcripts in the',
    policy: 'Privacy Policy',
    request: 'How to request access, correction, or deletion',
  },
}

export async function generateMetadata() {
  const locale = await getLocale()
  const { title, description } = copy[locale]
  return pageMetadata({ title, description, path: '/terms', locale })
}

const linkStyle = 'text-link font-medium'

export default async function TermsPage() {
  const locale = await getLocale()
  const t = copy[locale]
  const sections = [
    ['features', t.featuresTitle, t.features],
    ['credits', t.creditsTitle, t.credits],
    ['fair-use', t.fairUseTitle, t.fairUse],
  ]
  return (
    <main className="page-shell max-w-[760px] pb-16">
      <header className="page-head">
        <h1>{accentTitle(t.title)}</h1>
        <p>{t.intro}</p>
      </header>
      <div className="space-y-9">
        <section aria-labelledby="account-title">
          <h2 id="account-title" className="text-lg font-semibold tracking-[-.01em]">{t.accountTitle}</h2>
          <p className="muted mt-2 max-w-[65ch] leading-relaxed">
            {t.account}{' '}<a href="https://discord.com/terms" className={linkStyle}>{t.discordTerms}</a>{localize(locale, '', '.')}
          </p>
        </section>
        {sections.map(([id, title, body]) => (
          <section key={id} aria-labelledby={id + '-title'}>
            <h2 id={id + '-title'} className="text-lg font-semibold tracking-[-.01em]">{title}</h2>
            <p className="muted mt-2 max-w-[65ch] leading-relaxed">{body}</p>
          </section>
        ))}
        <section aria-labelledby="policy-title">
          <h2 id="policy-title" className="text-lg font-semibold tracking-[-.01em]">{t.privacyTitle}</h2>
          <p className="muted mt-2 max-w-[65ch] leading-relaxed">
            {t.privacy}{' '}<Link href="/privacy" className={linkStyle}>{t.policy}</Link>{localize(locale, '', '.')}
          </p>
          <p className="muted mt-2 max-w-[65ch] leading-relaxed">
            <Link href="/privacy#data-requests" className={linkStyle}>{t.request}</Link>
          </p>
        </section>
      </div>
    </main>
  )
}

import Link from '@/components/i18n/link'
import { getLocale } from '@/lib/site-locale'
import { localize } from '@/lib/i18n'
import { pageMetadata } from '@/lib/site-metadata'
import { PrivacyContact } from './privacy-contact'
import { accentTitle } from '@/components/fui/accent-title'

const copy = {
  th: {
    title: 'นโยบายความเป็นส่วนตัว',
    description: 'ข้อมูลที่ Prism ใช้เมื่อเข้าระบบด้วย Discord จัดการเซิร์ฟเวอร์ และขอเข้าถึง แก้ไข หรือลบข้อมูล',
    intro: 'นโยบายนี้อธิบายการใช้ข้อมูลส่วนบุคคลเมื่อผู้ใช้เรียกคำสั่งบอท เข้าสู่ระบบ หรือจัดการเซิร์ฟเวอร์ผ่านเว็บไซต์ รวมถึงวิธีขอเข้าถึง แก้ไข หรือลบข้อมูลที่ Prism จัดเก็บ',
    discordTitle: 'ข้อมูลจาก Discord',
    discordBefore: 'เมื่อผู้ใช้ลงชื่อเข้าใช้ Prism จะขอสิทธิ์ OAuth2',
    discordAnd: 'และ',
    discordAfter: 'เพื่ออ่านรหัสผู้ใช้ Discord (User ID) ชื่อบัญชี รูปโปรไฟล์ (Avatar) รหัสเซิร์ฟเวอร์ (Guild ID) ชื่อเซิร์ฟเวอร์ และสิทธิ์ของผู้ใช้ แดชบอร์ดแสดงเฉพาะเซิร์ฟเวอร์ที่ผู้ใช้มีสิทธิ์จัดการ เมื่อผู้ใช้ส่งคำสั่ง กดปุ่ม หรือส่งแบบฟอร์ม Discord จะส่งข้อมูลการโต้ตอบ เช่น รหัสผู้ใช้ รหัสเซิร์ฟเวอร์ รหัสช่อง และค่าที่กรอกเพื่อให้ Prism ดำเนินการตามคำขอ',
    cookieTitle: 'คุกกี้และภาษาที่เลือก',
    cookie: 'Prism ใช้คุกกี้เข้ารหัสแบบ HttpOnly ชั่วคราวไม่เกิน 10 นาทีเพื่อเก็บค่า OAuth state และ PKCE verifier เว็บตรวจ state เมื่อ Discord ส่งคุณกลับมาและแลกรหัสเป็นโทเค็นบนเซิร์ฟเวอร์ คุกกี้เซสชันที่เข้ารหัสเก็บโทเค็นเข้าถึงได้นานไม่เกิน 7 วัน (เท่าอายุโทเค็นของ Discord) หรือตามอายุโทเค็นหากสั้นกว่า ระบบใช้ Secure บน HTTPS และล้างคุกกี้ทั้งสองเมื่อคุณออกจากระบบ',
    serverTitle: 'ข้อมูลเซิร์ฟเวอร์และโหมดทดลอง',
    server: 'แดชบอร์ดที่เชื่อมต่อจริงอ่านการตั้งค่าและสถิติจาก Supabase เช่น ยอดเครดิต จำนวนสมาชิกที่ได้รับ XP จำนวนการ์ด และจำนวนทิกเก็ต เมื่อผู้ดูแลเปลี่ยนการตั้งค่า ระบบบันทึกรหัสผู้ดำเนินการ ประเภทเหตุการณ์ และชื่อรายการที่แก้ไขเพื่อให้ตรวจสอบย้อนหลังได้ เว็บให้บริการผ่าน Vercel',
    demo: 'คลังสะสมและการตั้งค่าในโหมดพรีวิวอาจบันทึกข้อมูลตัวอย่างในพื้นที่จัดเก็บของเบราว์เซอร์ คุณล้างข้อมูลตัวอย่างได้จากการตั้งค่าข้อมูลเว็บไซต์ของเบราว์เซอร์',
    ticketTitle: 'ประวัติการสนทนาในทิกเก็ต',
    ticket: 'แดชบอร์ดเวอร์ชันนี้ให้ทดลองดาวน์โหลด Transcript จากข้อมูลตัวอย่าง เมื่อเปิดใช้ Transcript จริง ไฟล์ที่บันทึกข้อความในทิกเก็ตจะอยู่ในพื้นที่จัดเก็บแบบส่วนตัวของ Supabase โดยตรวจสิทธิ์ฝั่งเซิร์ฟเวอร์ก่อนออกลิงก์ดาวน์โหลดชั่วคราว การเข้าถึงจำกัดเฉพาะผู้เปิดทิกเก็ตและผู้ดูแลหรือเจ้าหน้าที่ที่ได้รับบทบาทสำหรับทิกเก็ตนั้น ผู้ใช้ควรส่งเฉพาะข้อมูลที่จำเป็นต่อการช่วยเหลือและจำกัดการเผยแพร่ลิงก์ดาวน์โหลดไว้กับผู้มีสิทธิ์',
    discordPolicyBefore: 'การใช้บัญชี Discord และข้อมูลที่ Discord ประมวลผลอยู่ภายใต้',
    discordPolicy: 'นโยบายความเป็นส่วนตัวของ Discord',
    termsBefore: 'อ่านข้อกำหนดเพิ่มเติมใน',
    terms: 'ข้อกำหนดการใช้บริการ Prism',
  },
  en: {
    title: 'Privacy Policy',
    description: 'How Prism handles data when you sign in with Discord, manage servers, or request access, correction, or deletion.',
    intro: 'This policy explains how Prism uses personal data when you run bot commands, sign in, or manage servers through the website. It also explains how to request access to, correction of, or deletion of data Prism stores.',
    discordTitle: 'Discord data',
    discordBefore: 'When you sign in, Prism requests the OAuth2 scopes',
    discordAnd: 'and',
    discordAfter: 'to read your Discord user ID, account name, avatar, guild ID, server name, and permissions. The dashboard lists servers you can manage. When you run a command, press a button, or submit a form, Discord sends interaction data such as your user, server, and channel IDs and submitted values so Prism can handle your request.',
    cookieTitle: 'Cookies and language selection',
    cookie: 'Prism stores the OAuth state and PKCE verifier in an encrypted HttpOnly cookie for up to 10 minutes. Prism checks the state when Discord returns you to the site and exchanges the code for a token on the server. The encrypted session cookie holds the access token for up to 7 days (the life of a Discord token), or until the token expires if sooner. Cookies use Secure on HTTPS, and signing out clears both cookies.',
    serverTitle: 'Server data and demos',
    server: 'The connected dashboard reads settings and statistics from Supabase, including credit balances, members who earned XP, cards, and tickets. When a moderator updates settings, Prism records the actor ID, event type, and names of the fields changed for auditing. Vercel hosts the website.',
    demo: 'The card collection and preview settings may keep sample data in your browser’s storage. You can clear it through your browser’s site data settings.',
    ticketTitle: 'Ticket transcripts',
    ticket: 'The dashboard currently lets you try downloading a sample transcript. When live transcripts are enabled, files containing ticket messages will use private Supabase storage. Prism will check permissions on the server before creating a temporary download link. Access is limited to the ticket opener and administrators or staff with the designated role. Share only the information needed for support, and keep download links within the authorized group.',
    discordPolicyBefore: 'Your Discord account and data processed by Discord are subject to the',
    discordPolicy: 'Discord Privacy Policy',
    termsBefore: 'For additional terms, see the',
    terms: 'Prism Terms of Service',
  },
}

export async function generateMetadata() {
  const locale = await getLocale()
  const { title, description } = copy[locale]
  return pageMetadata({ title, description, path: '/privacy', locale })
}

const linkStyle = 'text-link font-medium'

export default async function PrivacyPage() {
  const locale = await getLocale()
  const t = copy[locale]
  return (
    <main className="page-shell max-w-[760px] pb-16">
      <header className="page-head">
        <h1>{accentTitle(t.title)}</h1>
        <p>{t.intro}</p>
      </header>
      <div className="space-y-9">
        <section aria-labelledby="discord-data-title">
          <h2 id="discord-data-title" className="text-lg font-semibold tracking-[-.01em]">{t.discordTitle}</h2>
          <p className="muted mt-2 max-w-[65ch] leading-relaxed">
            {t.discordBefore}{' '}<code>identify</code>{' '}{t.discordAnd}{' '}<code>guilds</code>{' '}{t.discordAfter}
          </p>
        </section>
        <section aria-labelledby="cookie-title">
          <h2 id="cookie-title" className="text-lg font-semibold tracking-[-.01em]">{t.cookieTitle}</h2>
          <p className="muted mt-2 max-w-[65ch] leading-relaxed">{t.cookie}</p>
          <p className="muted mt-2 max-w-[65ch] leading-relaxed">{localize(locale,
            'เว็บไซต์ใช้ URL เพื่อเปิดหน้าในภาษาที่คุณเลือก',
            'The site uses page URLs to open content in the language you choose.',
          )}</p>
        </section>
        <section aria-labelledby="analytics-title">
          <h2 id="analytics-title" className="text-lg font-semibold tracking-[-.01em]">{localize(locale, 'สถิติการเข้าชม', 'Website analytics')}</h2>
          <p className="muted mt-2 max-w-[65ch] leading-relaxed">{localize(locale,
            'Prism ใช้ Vercel Web Analytics เพื่อวัดการเข้าชมหน้าสาธารณะ ระบบตัดพารามิเตอร์และส่วนท้ายของ URL ออกจากข้อมูลที่ส่ง และไม่เก็บการเข้าชมแดชบอร์ด',
            'Prism uses Vercel Web Analytics to measure traffic to public pages. Prism strips query parameters and fragments from the page URLs it submits and excludes dashboard visits.',
          )}</p>
        </section>
        <section aria-labelledby="server-data-title">
          <h2 id="server-data-title" className="text-lg font-semibold tracking-[-.01em]">{t.serverTitle}</h2>
          <p className="muted mt-2 max-w-[65ch] leading-relaxed">{t.server}</p>
          <p className="muted mt-2 max-w-[65ch] leading-relaxed">{t.demo}</p>
        </section>
        <section aria-labelledby="message-content-title">
          <h2 id="message-content-title" className="text-lg font-semibold tracking-[-.01em]">{localize(locale, 'การอ่านข้อความในเซิร์ฟเวอร์', 'Reading server messages')}</h2>
          <p className="muted mt-2 max-w-[65ch] leading-relaxed">{localize(locale,
            'Prism อ่านข้อความเฉพาะในเซิร์ฟเวอร์ที่เปิดฟีเจอร์นั้นในแดชบอร์ด และใช้เฉพาะกับฟีเจอร์นั้น: อ่านออกเสียงด้วย TTS, ค้นเพลงจากชื่อที่พิมพ์ในห้องเพลง, ตอบกลับอัตโนมัติตามคำที่เซิร์ฟเวอร์ตั้ง, Starboard และบันทึกข้อความที่ถูกแก้หรือลบลงห้อง log ของเซิร์ฟเวอร์นั้น Prism ไม่เก็บข้อความไว้ในฐานข้อมูล ไม่ขายหรือแบ่งปัน และไม่ใช้ฝึก AI ระบบเลเวลใช้แค่เวลาที่ส่งข้อความกับรหัสผู้ส่ง ไม่ใช้เนื้อความ ข้อความที่อ่านออกเสียงจะถูกส่งไปยังบริการแปลงข้อความเป็นเสียงเพื่อสร้างเสียงเท่านั้น',
            'Prism reads messages only in servers that turned the matching feature on in the dashboard, and only for that feature: reading chat aloud with TTS, finding songs typed in the music request channel, the server’s own autoresponders, Starboard, and posting edited or deleted messages to that server’s own log channel. Prism does not keep message text in its database, does not sell or share it, and does not use it to train AI. Levels use only when a message was sent and who sent it, never the text. Text read aloud is sent to a text-to-speech service only to make the audio.',
          )}</p>
        </section>
        <section aria-labelledby="membership-activity-title">
          <h2 id="membership-activity-title" className="text-lg font-semibold tracking-[-.01em]">Member activity</h2>
          <p className="muted mt-2 max-w-[65ch] leading-relaxed">When the Member Worker is connected, Prism records join and departure events for server analytics. An event record contains the server ID, event type, received time, reported member count, and a hashed key to avoid counting retries twice. Server administrators see aggregate counts. New events remove that server’s records older than 45 days.</p>
        </section>
        <section aria-labelledby="tickets-title">
          <h2 id="tickets-title" className="text-lg font-semibold tracking-[-.01em]">{t.ticketTitle}</h2>
          <p className="muted mt-2 max-w-[65ch] leading-relaxed">{t.ticket}</p>
        </section>
        <PrivacyContact locale={locale} />
        <div className="muted space-y-1 text-sm leading-relaxed">
          <p>{t.discordPolicyBefore}{' '}<a href="https://discord.com/privacy" className={linkStyle}>{t.discordPolicy}</a>{localize(locale, '', '.')}</p>
          <p>{t.termsBefore}{' '}<Link href="/terms" className={linkStyle}>{t.terms}</Link>{localize(locale, '', '.')}</p>
        </div>
      </div>
    </main>
  )
}

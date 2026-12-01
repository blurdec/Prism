import Link from '@/components/i18n/link'
import { getLocale, localize } from '@/lib/i18n'
import { Activity, ArrowDown, ArrowUpRight, BookOpen, Boxes, ChevronDown, CircleHelp, Headphones, MessageSquare, ShieldCheck, Users } from 'lucide-react'
import { DiscordSupportLink } from '@/components/shell/discord-support-link'
import { readSupportInvite } from '@/lib/discord/support-invite'
import { pageMetadata } from '@/lib/site-metadata'

type Props = { params: Promise<{ locale: string }> }

const pageCopy = {
  th: { title: 'คำถามที่พบบ่อย', description: 'ตรวจสิทธิ์ที่ Prism ขอเมื่อเชิญบอท Discord ดูวิธีเปิดใช้ฟีเจอร์ และค้นหาช่องทางช่วยเหลือ' },
  en: { title: 'Frequently asked questions', description: 'Review the permissions Prism requests, learn how to enable features, and find support.' },
}

export async function generateMetadata({ params }: Props) {
  const locale = await getLocale(params)
  return pageMetadata({ ...pageCopy[locale], path: '/faq', locale })
}

const permissionGroups = [
  {
    title: { th: 'ข้อความและเธรด', en: 'Messages and threads' },
    icon: MessageSquare,
    detail: { th: 'ดูห้อง ส่งข้อความ ส่งข้อความในเธรด และอ่านข้อความย้อนหลังเพื่อโต้ตอบในห้องสนทนา ฝังลิงก์ แนบไฟล์ และเพิ่มรีแอ็กชันเพื่อส่งเนื้อหาและตอบกลับ', en: 'View channels, send messages, send messages in threads, and read message history to participate in conversations. Embed links, attach files, and add reactions to share content and respond.' },
  },
  {
    title: { th: 'ห้องเสียง', en: 'Voice channels' },
    icon: Headphones,
    detail: { th: 'เชื่อมต่อห้องเสียง พูด และใช้การตรวจจับเสียงเพื่อเล่นเพลงในห้องเสียง', en: 'Connect, speak, and use voice activity to play music in voice channels.' },
  },
  {
    title: { th: 'จัดห้องและดูแลทิกเก็ต', en: 'Channels and tickets' },
    icon: Boxes,
    detail: { th: 'จัดการห้องและบทบาทเพื่อสร้างโครงสร้างเซิร์ฟเวอร์และกำหนดสิทธิ์ห้องทิกเก็ต ผู้ดูแลปรับสิทธิ์เหล่านี้ตามโมดูลที่เปิดใช้ได้ใน Discord', en: 'Manage channels and roles to set up the server structure and ticket channel permissions. Administrators can adjust these permissions in Discord based on the modules they enable.' },
  },
  {
    title: { th: 'ยศดีเจและทีมดูแล', en: 'DJ and moderator roles' },
    icon: Users,
    detail: { th: 'ผู้ดูแลเลือกยศดีเจและทีมทิกเก็ตตามหน้าที่ หากจะใช้คำสั่งลบข้อความ จำกัดเวลาสมาชิก เตะ หรือแบน ต้องมอบสิทธิ์ของคำสั่งนั้นให้บอทเพิ่มเติม', en: 'Administrators assign roles for DJs and ticket staff. Deleting messages, timing out members, kicking, and banning require separate permissions for those commands.' },
  },
]

const textLink = 'font-medium text-cyan-200 underline underline-offset-4 hover:text-cyan-100'

export default async function FaqPage({ params }: Props) {
  const locale = await getLocale(params)
  const t = (th: string, en: string) => localize(locale, th, en)
  const supportInvite = readSupportInvite()
  const questions = [
    {
      question: t('บอท Prism ใช้งานฟรีทั้งหมดหรือไม่?', 'Is Prism free to use?'),
      answer: t('แผน Free ให้ใช้ฟีเจอร์หลักได้ฟรีเมื่อเปิดให้บริการ ส่วนการโหวตบอทเพื่อปลดล็อกฟีเจอร์เสริมและการอัปเกรดเป็น Prism Pro อยู่ในแผนพัฒนาภายหน้า ขณะนี้ทุกคนสามารถทดลองฟีเจอร์ตัวอย่างบนเว็บไซต์ได้ฟรี', 'The Free plan includes core features as they become available. Prism Pro upgrades and voting rewards are planned. You can try the website demos for free today.'),
    },
    {
      question: t('ปิดกาชาหรือมินิเกม แล้วใช้เฉพาะเพลงหรือทิกเก็ตได้ไหม?', 'Can I turn off card draws and mini-games and keep music or tickets?'),
      answer: t('แดชบอร์ดแยกการตั้งค่าเพลงและทิกเก็ต ผู้ดูแลจำกัดการใช้คำสั่งตามห้องและบทบาทใน Discord ได้ ส่วนการตั้งค่ากาชาและมินิเกมยังอยู่ในโหมดพรีวิว', 'The dashboard has separate settings for music and tickets. Administrators can restrict commands by channel and role in Discord. Card draw and mini-game settings are still in preview.'),
    },
    {
      question: t('ทำไมใบเชิญบอทถึงไม่ขอสิทธิ์ Administrator?', 'Why does the bot invite omit Administrator permission?'),
      answer: <>
        {t('Prism ขอสิทธิ์ตามงาน เช่น เล่นเพลงและตั้งสิทธิ์ห้องทิกเก็ต ผู้ดูแลปรับสิทธิ์ของบอทให้เหมาะกับเซิร์ฟเวอร์ได้ใน Discord ดู', 'Prism requests permissions for specific tasks, such as playing music and managing ticket channels. You can adjust the bot’s permissions in Discord. See the')}
        {' '}<a href="#bot-permissions" className={textLink}>{t('รายละเอียดสิทธิ์ในใบเชิญ', 'permissions in the invite')}</a>{t('', '.')}
      </>,
    },
    {
      question: t('พบปัญหาหรืออยากเสนอฟีเจอร์ใหม่ ต้องติดต่อที่ไหน?', 'Where can I report a problem or suggest a feature?'),
      answer: <>
        {t('ดู', 'Check the')}{' '}<Link href="/commands" className={textLink}>{t('คู่มือคำสั่ง', 'command guide')}</Link>
        {' '}{t('เพื่อเช็กวิธีใช้และสิทธิ์ หรือดู', 'for usage and permissions, or visit')}
        {' '}<Link href="/status" className={textLink}>{t('สถานะระบบ', 'system status')}</Link>
        {' '}{t('เมื่อบริการตอบสนองผิดปกติ', 'if a service is unresponsive.')}
        {' '}{supportInvite
          ? <>
              {t('หากต้องการแจ้งบั๊กหรือเสนอฟีเจอร์ ให้ติดต่อทีมพัฒนาผ่าน', 'Report bugs or suggest features in the')}
              {' '}<DiscordSupportLink href={supportInvite} className={`${textLink} inline-flex items-center gap-1.5`}>{t('Discord สำหรับซัพพอร์ต', 'Discord support server')}</DiscordSupportLink>{t('', '.')}
            </>
          : t('สำหรับปัญหาเฉพาะเซิร์ฟเวอร์ โปรดติดต่อผู้ดูแลเซิร์ฟเวอร์นั้น', 'For issues limited to one server, contact that server’s administrators.')}
      </>,
    },
  ]

  return (
    <main className="page-shell pb-16 sm:pb-20">
      <header className="border-b border-white/10 pb-8 pt-9 sm:pb-10 sm:pt-14">
        <span className="eyebrow"><CircleHelp size={16} aria-hidden="true" /> {t('ศูนย์ช่วยเหลือ Prism', 'Prism Help Center')}</span>
        <h1 className="mt-3 text-4xl font-bold tracking-tight sm:text-5xl lg:text-6xl">{pageCopy[locale].title}</h1>
        <p className="muted mt-4 max-w-2xl leading-relaxed sm:text-lg">
          {t('ตรวจสิทธิ์ที่ Prism ขอเมื่อเชิญบอท ดูว่าแต่ละฟีเจอร์เปิดใช้ได้อย่างไร และค้นหาช่องทางติดต่อเมื่อพบปัญหา', 'Review the bot’s permissions, learn how to enable features, and find help when something goes wrong.')}
        </p>
        <nav aria-label={t('หัวข้อในหน้านี้', 'On this page')} className="mt-6 flex flex-wrap gap-2.5">
          <a href="#bot-permissions" className="button button-primary">{t('ดูสิทธิ์ที่บอทขอ', 'Review bot permissions')} <ArrowDown size={15} aria-hidden="true" /></a>
          <a href="#support" className="button">{t('ไปที่ช่องทางช่วยเหลือ', 'Get help')} <ArrowDown size={15} aria-hidden="true" /></a>
        </nav>
      </header>

      <div className="grid items-start gap-10 pt-9 sm:pt-12 lg:grid-cols-[minmax(0,1fr)_minmax(16rem,0.38fr)]">
        <div className="min-w-0 space-y-10">
          <section id="bot-permissions" className="scroll-mt-24" aria-labelledby="permissions-title">
            <div className="panel rounded-xl! border-indigo-300/20! bg-indigo-400/[0.07]!">
              <div className="flex items-start gap-3 sm:gap-4">
                <span className="feature-icon shrink-0"><ShieldCheck size={20} aria-hidden="true" /></span>
                <div>
                  <h2 id="permissions-title" className="text-2xl font-semibold sm:text-3xl">{t('สิทธิ์ที่ Prism ขอ', 'Permissions Prism requests')}</h2>
                  <p className="muted mt-2 leading-relaxed">
                    {t('ใบเชิญ Prism ไม่ขอสิทธิ์ Administrator ผู้ดูแลเซิร์ฟเวอร์สามารถปรับสิทธิ์และบทบาทใน Discord ให้เหมาะกับโมดูลที่เปิดใช้', 'Prism’s invite does not request Administrator permission. Server administrators can adjust permissions and roles in Discord to match the modules they enable.')}
                  </p>
                </div>
              </div>
              <ul className="mt-5 grid gap-3 sm:grid-cols-2">
                {permissionGroups.map(({ title, icon: Icon, detail }) => (
                  <li key={title.th} className="min-w-0 rounded-lg border border-white/10 bg-black/25 p-4">
                    <h3 className="flex items-start gap-2.5 text-base font-semibold">
                      <Icon size={17} className="mt-0.5 shrink-0 text-cyan-200" aria-hidden="true" /> {title[locale]}
                    </h3>
                    <p className="muted mt-2 text-sm leading-relaxed">{detail[locale]}</p>
                  </li>
                ))}
              </ul>
              <Link href="/commands" className={`${textLink} mt-4 inline-flex min-h-11 items-center gap-2 text-sm`}>
                {t('ดูสิทธิ์ของแต่ละคำสั่ง', 'See permissions for each command')} <ArrowUpRight size={16} className="shrink-0" aria-hidden="true" />
              </Link>
            </div>
          </section>

          <section aria-labelledby="questions-title">
            <h2 id="questions-title" className="text-2xl font-semibold sm:text-3xl">{t('การใช้งานบอท', 'Using the bot')}</h2>
            <div className="mt-4 space-y-3">
              {questions.map(({ question, answer }) => (
                <details key={question} name="prism-faq" className="group rounded-xl border border-white/10 bg-white/[0.028] open:border-indigo-300/35">
                  <summary className="flex list-none items-center justify-between gap-4 rounded-xl px-4 py-4 font-semibold leading-relaxed hover:bg-white/[0.035] sm:px-5 [&::-webkit-details-marker]:hidden">
                    {question}<ChevronDown size={18} className="shrink-0 text-indigo-200 transition-transform group-open:rotate-180" aria-hidden="true" />
                  </summary>
                  <p className="muted border-t border-white/10 px-4 py-4 leading-relaxed sm:px-5">{answer}</p>
                </details>
              ))}
            </div>
          </section>
        </div>

        <section id="support" className="panel scroll-mt-24" aria-labelledby="support-title">
          <h2 id="support-title" className="text-xl font-semibold">{t('ช่องทางช่วยเหลือ', 'Get help')}</h2>
          <p className="muted mt-2 text-sm leading-relaxed">
            {supportInvite
              ? t('แจ้งบั๊กหรือเสนอฟีเจอร์กับทีมพัฒนาผ่าน Discord สำหรับซัพพอร์ต', 'Report bugs or suggest features in the Discord support server.')
              : t('สำหรับปัญหาเฉพาะเซิร์ฟเวอร์ ให้ติดต่อผู้ดูแลเซิร์ฟเวอร์นั้น', 'For server-specific problems, contact that server’s administrators.')}
          </p>
          <ul className="mt-4 space-y-2">
            {supportInvite && (
              <li><DiscordSupportLink href={supportInvite} className="button button-primary w-full justify-start! text-left">{t('Discord สำหรับซัพพอร์ต', 'Discord support server')}</DiscordSupportLink></li>
            )}
            <li><Link href="/commands" className="button w-full justify-start!"><BookOpen size={16} aria-hidden="true" /> {t('คู่มือคำสั่ง', 'Command guide')}</Link></li>
            <li><Link href="/status" className="button w-full justify-start!"><Activity size={16} aria-hidden="true" /> {t('สถานะระบบ', 'System status')}</Link></li>
          </ul>
        </section>
      </div>
    </main>
  )
}

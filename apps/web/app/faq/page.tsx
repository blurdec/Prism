import Link from 'next/link'
import { Activity, ArrowDown, ArrowUpRight, BookOpen, Boxes, ChevronDown, CircleHelp, Headphones, MessageSquare, ShieldCheck, Users } from 'lucide-react'
import { DiscordSupportLink } from '@/components/shell/discord-support-link'
import { readSupportInvite } from '@/lib/discord/support-invite'
import { pageMetadata } from '@/lib/site-metadata'

export const metadata = pageMetadata({
  title: 'คำถามที่พบบ่อย',
  description: 'ตรวจสิทธิ์ที่ Prism ขอเมื่อเชิญบอท Discord ดูวิธีเปิดใช้ฟีเจอร์ และค้นหาช่องทางช่วยเหลือ',
  path: '/faq',
})

const permissionGroups = [
  {
    title: 'ข้อความและเธรด',
    icon: MessageSquare,
    detail: 'ดูห้อง ส่งข้อความ ส่งข้อความในเธรด และอ่านข้อความย้อนหลังเพื่อโต้ตอบในห้องสนทนา ฝังลิงก์ แนบไฟล์ และเพิ่มรีแอ็กชันเพื่อส่งเนื้อหาและตอบกลับ',
  },
  {
    title: 'ห้องเสียง',
    icon: Headphones,
    detail: 'เชื่อมต่อห้องเสียง พูด และใช้การตรวจจับเสียงเพื่อเล่นเพลงในห้องเสียง',
  },
  {
    title: 'จัดห้องและดูแลทิกเก็ต',
    icon: Boxes,
    detail: 'จัดการห้องและบทบาทเพื่อสร้างโครงสร้างเซิร์ฟเวอร์และกำหนดสิทธิ์ห้องทิกเก็ต ผู้ดูแลปรับสิทธิ์เหล่านี้ตามโมดูลที่เปิดใช้ได้ใน Discord',
  },
  {
    title: 'ยศดีเจและทีมดูแล',
    icon: Users,
    detail: 'ผู้ดูแลเลือกยศดีเจและทีมทิกเก็ตตามหน้าที่ หากจะใช้คำสั่งลบข้อความ จำกัดเวลาสมาชิก เตะ หรือแบน ต้องมอบสิทธิ์ของคำสั่งนั้นให้บอทเพิ่มเติม',
  },
]

const textLink = 'font-medium text-cyan-200 underline underline-offset-4 hover:text-cyan-100'

export default function FaqPage() {
  const supportInvite = readSupportInvite()
  const questions = [
    {
      question: 'บอท Prism ใช้งานฟรีทั้งหมดหรือไม่?',
      answer: 'แผน Free ให้ใช้ฟีเจอร์หลักได้ฟรีเมื่อเปิดให้บริการ ส่วนการโหวตบอทเพื่อปลดล็อกฟีเจอร์เสริมและการอัปเกรดเป็น Prism Pro อยู่ในแผนพัฒนาภายหน้า ขณะนี้ทุกคนสามารถทดลองฟีเจอร์ตัวอย่างบนเว็บไซต์ได้ฟรี',
    },
    {
      question: 'ปิดกาชาหรือมินิเกม แล้วใช้เฉพาะเพลงหรือทิกเก็ตได้ไหม?',
      answer: 'แดชบอร์ดแยกการตั้งค่าเพลงและทิกเก็ต ผู้ดูแลจำกัดการใช้คำสั่งตามห้องและบทบาทใน Discord ได้ ส่วนการตั้งค่ากาชาและมินิเกมยังอยู่ในโหมดพรีวิว',
    },
    {
      question: 'ทำไมใบเชิญบอทถึงไม่ขอสิทธิ์ Administrator?',
      answer: <>Prism ขอสิทธิ์ตามงาน เช่น เล่นเพลงและตั้งสิทธิ์ห้องทิกเก็ต ผู้ดูแลปรับสิทธิ์ของบอทให้เหมาะกับเซิร์ฟเวอร์ได้ใน Discord ดู <a href="#bot-permissions" className={textLink}>รายละเอียดสิทธิ์ในใบเชิญ</a></>,
    },
    {
      question: 'พบปัญหาหรืออยากเสนอฟีเจอร์ใหม่ ต้องติดต่อที่ไหน?',
      answer: <>ดู <Link href="/commands" className={textLink}>คู่มือคำสั่ง</Link> เพื่อเช็กวิธีใช้และสิทธิ์ หรือดู <Link href="/status" className={textLink}>สถานะระบบ</Link> เมื่อบริการตอบสนองผิดปกติ {supportInvite
        ? <>หากต้องการแจ้งบั๊กหรือเสนอฟีเจอร์ ให้ใช้ <a href="#support" className={textLink}>ช่องทางติดต่อทีมพัฒนา</a></>
        : 'สำหรับปัญหาเฉพาะเซิร์ฟเวอร์ โปรดติดต่อผู้ดูแลเซิร์ฟเวอร์นั้น'}</>,
    },
  ]

  return (
    <main className="page-shell pb-16 sm:pb-20">
      <header className="border-b border-white/10 pb-8 pt-9 sm:pb-10 sm:pt-14">
        <span className="eyebrow"><CircleHelp size={16} aria-hidden="true" /> ศูนย์ช่วยเหลือ Prism</span>
        <h1 className="mt-3 text-4xl font-bold tracking-tight sm:text-5xl lg:text-6xl">คำถามที่พบบ่อย</h1>
        <p className="muted mt-4 max-w-2xl leading-relaxed sm:text-lg">
          ตรวจสิทธิ์ที่ Prism ขอเมื่อเชิญบอท ดูว่าแต่ละฟีเจอร์เปิดใช้ได้อย่างไร และค้นหาช่องทางติดต่อเมื่อพบปัญหา
        </p>
        <nav aria-label="หัวข้อในหน้านี้" className="mt-6 flex flex-wrap gap-2.5">
          <a href="#bot-permissions" className="button button-primary">ดูสิทธิ์ที่บอทขอ <ArrowDown size={15} aria-hidden="true" /></a>
          <a href="#support" className="button">ไปที่ช่องทางช่วยเหลือ <ArrowDown size={15} aria-hidden="true" /></a>
        </nav>
      </header>

      <div className="grid items-start gap-10 pt-9 sm:pt-12 lg:grid-cols-[minmax(0,1fr)_minmax(16rem,0.38fr)]">
        <div className="min-w-0 space-y-10">
          <section id="bot-permissions" className="scroll-mt-24" aria-labelledby="permissions-title">
            <div className="panel rounded-xl! border-indigo-300/20! bg-indigo-400/[0.07]!">
              <div className="flex items-start gap-3 sm:gap-4">
                <span className="feature-icon shrink-0"><ShieldCheck size={20} aria-hidden="true" /></span>
                <div>
                  <h2 id="permissions-title" className="text-2xl font-semibold sm:text-3xl">สิทธิ์ที่ Prism ขอ</h2>
                  <p className="muted mt-2 leading-relaxed">
                    ใบเชิญ Prism ไม่ขอสิทธิ์ Administrator ผู้ดูแลเซิร์ฟเวอร์สามารถปรับสิทธิ์และบทบาทใน Discord ให้เหมาะกับโมดูลที่เปิดใช้
                  </p>
                </div>
              </div>
              <ul className="mt-5 grid gap-3 sm:grid-cols-2">
                {permissionGroups.map(({ title, icon: Icon, detail }) => (
                  <li key={title} className="min-w-0 rounded-lg border border-white/10 bg-black/25 p-4">
                    <h3 className="flex items-start gap-2.5 text-base font-semibold">
                      <Icon size={17} className="mt-0.5 shrink-0 text-cyan-200" aria-hidden="true" /> {title}
                    </h3>
                    <p className="muted mt-2 text-sm leading-relaxed">{detail}</p>
                  </li>
                ))}
              </ul>
              <Link href="/commands" className={`${textLink} mt-4 inline-flex min-h-11 items-center gap-2 text-sm`}>
                ดูสิทธิ์ของแต่ละคำสั่ง <ArrowUpRight size={16} className="shrink-0" aria-hidden="true" />
              </Link>
            </div>
          </section>

          <section aria-labelledby="questions-title">
            <h2 id="questions-title" className="text-2xl font-semibold sm:text-3xl">การใช้งานบอท</h2>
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
          <h2 id="support-title" className="text-xl font-semibold">ช่องทางช่วยเหลือ</h2>
          <p className="muted mt-2 text-sm leading-relaxed">
            {supportInvite
              ? 'แจ้งบั๊กหรือเสนอฟีเจอร์กับทีมพัฒนาผ่าน Discord Support Server'
              : 'สำหรับปัญหาเฉพาะเซิร์ฟเวอร์ ให้ติดต่อผู้ดูแลเซิร์ฟเวอร์นั้น'}
          </p>
          <ul className="mt-4 space-y-2">
            {supportInvite && (
              <li><DiscordSupportLink href={supportInvite} className="button button-primary w-full justify-start! text-left">Discord Support Server</DiscordSupportLink></li>
            )}
            <li><Link href="/commands" className="button w-full justify-start!"><BookOpen size={16} aria-hidden="true" /> คู่มือคำสั่ง</Link></li>
            <li><Link href="/status" className="button w-full justify-start!"><Activity size={16} aria-hidden="true" /> สถานะระบบ</Link></li>
          </ul>
        </section>
      </div>
    </main>
  )
}

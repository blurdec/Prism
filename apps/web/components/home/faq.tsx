import Link from 'next/link'
import { ChevronDown, CircleHelp } from 'lucide-react'
import { DiscordSupportLink } from '@/components/shell/discord-support-link'

export function HomeFaq({ supportInvite }: { supportInvite: string | null }) {
  const items = [
    {
      question: 'บอท Prism ใช้งานฟรีทั้งหมดหรือไม่?',
      answer: 'ฟีเจอร์หลักในแผน Free ใช้งานได้ฟรี 100% เมื่อเปิดให้บริการ ส่วนฟีเจอร์เสริมจะปลดล็อกผ่านการโหวตบอทฟรีหรือการอัปเกรดเป็น Prism Pro ในอนาคต ตอนนี้ทดลองฟีเจอร์ตัวอย่างบนเว็บได้ฟรี',
    },
    {
      question: 'สามารถปิดระบบกาชาหรือมินิเกม แล้วเปิดใช้เฉพาะระบบเพลงหรือทิกเก็ตได้ไหม?',
      answer: 'แดชบอร์ดมีการตั้งค่าแยกสำหรับเพลงและทิกเก็ต ผู้ดูแลสามารถจำกัดคำสั่งที่เปิดใช้ตามห้องและยศผ่าน Discord ได้ ส่วนตัวเลือกกาชาและมินิเกมยังอยู่ในโหมดพรีวิว',
    },
    {
      question: 'ทำไมใบเชิญบอทถึงไม่ขอสิทธิ์ Administrator?',
      answer: 'Prism ขอสิทธิ์ตามงาน เช่น เชื่อมต่อห้องเสียง จัดการห้อง และกำหนดสิทธิ์ของห้องทิกเก็ต ผู้ดูแลสามารถปรับสิทธิ์ของบอทให้เหมาะกับเซิร์ฟเวอร์ได้ใน Discord',
    },
    {
      question: 'หากพบปัญหาการใช้งานหรืออยากเสนอฟีเจอร์ใหม่ ต้องติดต่อที่ไหน?',
      answer: <>
        {supportInvite && <>เข้าร่วม <DiscordSupportLink href={supportInvite} className="inline-flex items-center gap-1.5 text-cyan-200 underline underline-offset-4">Discord Support Server</DiscordSupportLink> เพื่อแจ้งบั๊กหรือเสนอฟีเจอร์กับทีมพัฒนา {' '}</>}
        ดู <Link href="/commands" className="text-cyan-200 underline underline-offset-4">คู่มือคำสั่งและสิทธิ์</Link> สำหรับวิธีตั้งค่า และตรวจ <Link href="/status" className="text-cyan-200 underline underline-offset-4">สถานะระบบ</Link> หากบริการตอบสนองผิดปกติ
        {!supportInvite && ' สำหรับปัญหาเฉพาะเซิร์ฟเวอร์ ให้ติดต่อผู้ดูแลเซิร์ฟเวอร์นั้น'}
      </>,
    },
  ]

  return (
    <section className="page-shell pt-14" aria-labelledby="home-faq-title">
      <header className="section-title">
        <span className="eyebrow"><CircleHelp size={16} aria-hidden /> ก่อนเชิญบอท</span>
        <h2 id="home-faq-title">คำถามที่พบบ่อย</h2>
      </header>
      <div className="mt-5 max-w-4xl space-y-3">
        {items.map(({ question, answer }) => (
          <details key={question} name="prism-home-faq" className="group rounded-xl border border-white/10 bg-white/[0.028] open:border-indigo-300/35">
            <summary className="flex cursor-pointer list-none items-center justify-between gap-4 rounded-xl px-4 py-4 font-semibold hover:bg-white/[0.035] sm:px-5 [&::-webkit-details-marker]:hidden">
              {question}<ChevronDown size={18} aria-hidden className="shrink-0 text-indigo-200 transition-transform group-open:rotate-180" />
            </summary>
            <p className="muted m-0 border-t border-white/10 px-4 py-4 leading-relaxed sm:px-5">{answer}</p>
          </details>
        ))}
      </div>
    </section>
  )
}

import Link from 'next/link'
import { ArrowRight, Boxes, FlaskConical, Headphones, Layers3, ShieldCheck, Ticket, UserPlus } from 'lucide-react'
import { CardShowcase } from '@/components/home/card-showcase'
import { DiscordPreview } from '@/components/home/discord-preview'
import { RoomPreview, TicketPreview, MusicPreview } from '@/components/home/feature-previews'
import { PreviewBadge } from '@/components/home/preview-badge'
import { VoteLink } from '@/components/shell/vote-link'

const features = [
  { href: '/features/music', title: 'ระบบเพลงและซาวด์แล็บ', description: 'จัดคิวเพลงสำหรับห้องเสียง แล้วลองปรับเสียงด้วย Bassboost, Nightcore และ 8D', icon: Headphones, Preview: MusicPreview },
  { href: '/cards', title: 'กาชาและคลังการ์ดสะสม', description: 'สำรวจภาพการ์ดและอัตราการสุ่ม ตั้งแต่ Rare ไปจนถึง Prism Mythic แล้วลองเปิดแพ็กในเดโม', icon: Layers3, Preview: CardShowcase },
  { href: '/features/rooms', title: 'จัดห้องอัตโนมัติ', description: 'เทียบห้องเดิมกับธีมใหม่ก่อนยืนยัน ดูได้ว่าห้องไหนจะใช้ต่อและห้องไหนจะสร้างเพิ่ม', icon: Boxes, Preview: RoomPreview },
  { href: '/features/tickets', title: 'ระบบทิกเก็ตซัพพอร์ต', description: 'แยกคำขอช่วยเหลือเป็นห้องส่วนตัว ให้สมาชิกคุยกับทีมดูแลและเก็บประวัติอย่างจำกัดสิทธิ์', icon: Ticket, Preview: TicketPreview },
] as const

export default function Home() {
  return (
    <main className="home">
      <section className="home-hero page-shell" aria-labelledby="home-title">
        <div className="hero-copy">
          <h1 id="home-title">เพลง เกม และเครื่องมือดูแล <em>ชุมชน Discord</em> ในบอทเดียว</h1>
          <p>จัดห้องอัตโนมัติ ดูแลระบบทิกเก็ต เปิดเสียงคุณภาพสูง และลองสุ่มการ์ดแรร์ประจำเซิร์ฟเวอร์อย่างปลอดภัย โดยไม่ขอสิทธิ์ Administrator</p>
          <div className="hero-actions">
            <a href="/invite" className="button button-primary"><UserPlus size={17} aria-hidden />เชิญบอทเข้าเซิร์ฟเวอร์</a>
            <Link href="/demo" className="button"><FlaskConical size={16} aria-hidden />ทดลองเล่นในหน้า Demo</Link>
            <VoteLink className="button" />
          </div>
        </div>
        <DiscordPreview />
      </section>

      <section className="page-shell border-t border-white/10 pt-10" aria-labelledby="features-title">
        <div className="section-title">
          <h2 id="features-title">ฟีเจอร์ของ Prism</h2>
          <p>สำรวจตัวอย่างของแต่ละระบบก่อนนำไปใช้กับเซิร์ฟเวอร์ของคุณ</p>
        </div>
        <div className="mt-6">
          {features.map(({ href, title, description, icon: Icon, Preview }, index) => (
            <article className="home-feature" key={href}>
              <div className={index % 2 === 1 ? 'lg:order-2' : undefined}>
                <div className="mb-3 flex flex-wrap items-center gap-3">
                  <span className="feature-icon"><Icon size={20} aria-hidden /></span>
                  <PreviewBadge />
                </div>
                <h3 className="text-2xl font-bold sm:text-3xl">{title}</h3>
                <p className="muted mt-2 max-w-[48ch] leading-relaxed">{description}</p>
                <Link href={href} className="mt-3 inline-flex min-h-11 items-center gap-2 font-semibold text-cyan-100 underline-offset-4 hover:underline" aria-label={`ดูรายละเอียดหมวดนี้: ${title}`}>
                  ดูรายละเอียดหมวดนี้<ArrowRight size={16} aria-hidden />
                </Link>
              </div>
              <Preview />
            </article>
          ))}
        </div>
      </section>

      <section className="page-shell mt-5" aria-labelledby="security-title">
        <div className="panel flex flex-wrap items-center justify-between gap-4 border-cyan-300/20">
          <h2 id="security-title" className="flex items-center gap-3 font-semibold">
            <ShieldCheck size={23} className="shrink-0 text-cyan-200" aria-hidden />
            <span>ไม่ขอสิทธิ์ Administrator<span className="text-cyan-300" aria-hidden> · </span><wbr />ปรับสิทธิ์แยกตามโมดูลได้</span>
          </h2>
          <Link href="/faq#bot-permissions" className="button">ดูสิทธิ์ที่บอทขอ<ArrowRight size={16} aria-hidden /></Link>
        </div>
      </section>

      <section className="page-shell mt-10" aria-labelledby="start-title">
        <div className="panel home-final-cta flex flex-wrap items-center justify-between gap-4">
          <h2 id="start-title" className="text-2xl font-bold">เพิ่ม Prism ในเซิร์ฟเวอร์ของคุณ</h2>
          <div className="hero-actions">
            <a className="button button-primary" href="/invite"><UserPlus size={17} aria-hidden />เชิญบอทเข้าเซิร์ฟเวอร์</a>
            <VoteLink className="button" />
          </div>
        </div>
      </section>
    </main>
  )
}

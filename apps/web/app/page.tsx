import Link from 'next/link'
import { Activity, ArrowDown, ArrowRight, BookOpen, Boxes, Coins, FlaskConical, Headphones, Layers3, MessageSquare, ShieldCheck, SlidersHorizontal, UserPlus, Users, Workflow } from 'lucide-react'
import { commands } from '@/components/commands/catalog'
import { DemoTabs } from '@/components/demo/tabs'
import { CardShowcase } from '@/components/home/card-showcase'
import { DiscordPreview } from '@/components/home/discord-preview'
import { PreviewBadge } from '@/components/home/preview-badge'
import { Pricing } from '@/components/home/pricing'
import { HomeFaq } from '@/components/home/faq'
import { DiscordSupportLink } from '@/components/shell/discord-support-link'
import { readSupportInvite } from '@/lib/discord/support-invite'

const flywheel = [
  { title: 'ฟังเพลงด้วยกัน', details: 'เปิดเพลงในห้องเสียงและดูความเคลื่อนไหวของคิวจากหน้าเว็บ', icon: Headphones },
  { title: 'สะสมเครดิต', details: 'กิจกรรมในชุมชนและมินิเกมช่วยให้สมาชิกเก็บเครดิตไว้ใช้ภายในเซิร์ฟเวอร์', icon: Coins },
  { title: 'ปลดล็อกคอลเลกชัน', details: 'ใช้เครดิตสุ่มการ์ด แล้วสำรวจระดับความหายากในคลังการ์ด', icon: Layers3 },
  { title: 'จัดการชุมชน', details: 'แอดมินตั้งยศดีเจ จัดห้อง และดูแลงานซัพพอร์ตจากแดชบอร์ด', icon: Boxes },
]

const trustStats = [
  { title: `${commands.length} คำสั่งในคู่มือ`, detail: 'ครอบคลุมเพลง กาชา จัดห้อง และทิกเก็ต พร้อมสถานะของแต่ละคำสั่ง', href: '/commands', linkText: 'เปิดคู่มือคำสั่ง', icon: BookOpen },
  { title: 'ไม่ขอสิทธิ์ Administrator', detail: 'ปรับสิทธิ์บอทให้เหมาะกับแต่ละโมดูลและบทบาทในเซิร์ฟเวอร์', href: '#bot-permissions', linkText: 'ดูสิทธิ์ที่ขอ', icon: ShieldCheck },
  { title: 'ตั้งค่าแยกตามโมดูล', detail: 'จัดการการตั้งค่าเพลงและทิกเก็ตแยกกันจากแดชบอร์ด', href: '/dashboard', linkText: 'ดูแดชบอร์ด', icon: SlidersHorizontal },
  { title: 'ทดลองบนเว็บฟรี 100%', detail: 'ลองระบบเพลง มินิเกม และตัวอย่างการจัดห้องได้เลย', href: '#playground', linkText: 'เปิดเดโม', icon: Coins },
]

const permissionGroups = [
  { title: 'แชทและห้องเสียง', icon: MessageSquare, detail: 'สิทธิ์ดูห้อง ส่งข้อความ และอ่านข้อความย้อนหลังใช้กับการตอบกลับ ส่วนสิทธิ์เชื่อมต่อและพูดใช้กับการเล่นเพลงในห้องเสียง' },
  { title: 'จัดห้องและดูแลทิกเก็ต', icon: Boxes, detail: 'ใบเชิญรวมสิทธิ์จัดการห้องและบทบาทเพื่อจัดโครงสร้างเซิร์ฟเวอร์และตั้งสิทธิ์ห้องทิกเก็ต ปรับสิทธิ์ให้ตรงกับโมดูลที่เปิดใช้ได้ใน Discord' },
  { title: 'ยศดีเจและทีมดูแล', icon: Users, detail: 'ผู้ดูแลเลือกยศดีเจและทีมทิกเก็ตตามหน้าที่ ส่วนสิทธิ์ลบข้อความ จำกัดเวลา เตะ หรือแบน ต้องมอบให้บอทเพิ่มเติมหากจะใช้คำสั่งดูแลเหล่านั้น' },
]

export default function Home() {
  const supportInvite = readSupportInvite()
  return (
    <main className="home">
      <section className="home-hero page-shell" aria-labelledby="home-title">
        <div className="hero-copy">
          <span className="hero-tag"><Activity size={14} aria-hidden /> Prism</span>
          <h1 id="home-title">ยกระดับชุมชน Discord ของคุณ <em>ด้วยบอทเดียวที่ครบทั้งเพลง เกม และระบบจัดการ</em></h1>
          <p>จัดห้องอัตโนมัติ ดูแลระบบทิกเก็ต เปิดเสียงคุณภาพสูง และลองสุ่มการ์ดแรร์ประจำเซิร์ฟเวอร์อย่างปลอดภัย โดยไม่ขอสิทธิ์ Administrator</p>
          <div className="hero-actions">
            <Link href="/invite" prefetch={false} className="button button-primary"><UserPlus size={17} aria-hidden /> เชิญบอทเข้าเซิร์ฟเวอร์ <ArrowRight size={16} aria-hidden /></Link>
            <a href="#playground" className="button">ทดลองเล่นในเว็บ <ArrowDown size={16} aria-hidden /></a>
            {supportInvite && <DiscordSupportLink href={supportInvite} className="button">เข้า Support Server</DiscordSupportLink>}
          </div>
          <a href="#bot-permissions" className="mt-5 inline-flex items-center gap-2 text-sm text-zinc-300 hover:text-cyan-100">
            <ShieldCheck size={16} className="text-cyan-300" aria-hidden /> ดูสิทธิ์ที่บอทขอก่อนเชิญ
          </a>
        </div>
        <DiscordPreview />
      </section>
      <section className="page-shell pb-10" aria-labelledby="prism-stats">
        <h2 id="prism-stats" className="sr-only">จุดเด่นของ Prism</h2>
        <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {trustStats.map(({ title, detail, href, linkText, icon: Icon }) => (
            <li key={title} className="panel flex min-w-0 flex-col items-start gap-3">
              <span className="feature-icon"><Icon size={20} aria-hidden /></span>
              <h3 className="text-base font-semibold">{title}</h3>
              <p className="muted text-sm leading-snug">{detail}</p>
              <Link href={href} className="mt-auto inline-flex items-center gap-1.5 text-sm text-cyan-100 underline-offset-4 hover:underline">
                {linkText}<ArrowRight size={14} aria-hidden />
              </Link>
            </li>
          ))}
        </ul>
      </section>
      <section id="playground" className="page-shell home-playground" aria-labelledby="playground-title">
        <header className="section-title">
          <span className="eyebrow"><FlaskConical size={15} aria-hidden /> INTERACTIVE DEMO</span>
          <div className="flex flex-wrap items-center gap-x-3"><h2 id="playground-title">ทดลองเล่น Prism</h2><PreviewBadge /></div>
          <p>ลองควบคุมเพลง เล่นมินิเกม หรือจัดห้อง Discord ด้วยข้อมูลจำลองในเบราว์เซอร์</p>
        </header>
        <DemoTabs />
      </section>
      <CardShowcase />
      <section id="flywheel" className="page-shell flywheel" aria-labelledby="flywheel-title">
        <div className="section-title">
          <span className="eyebrow"><Workflow size={16} aria-hidden /> กิจกรรมต่อยอด</span>
          <h2 id="flywheel-title">กิจกรรมในเซิร์ฟเวอร์เชื่อมถึงกัน</h2>
          <p>จากห้องเสียงสู่เครดิต การ์ดสะสม และรางวัลที่ชุมชนตั้งเองได้</p>
        </div>
        <ol className="flywheel-grid">
          {flywheel.map(({ title, details, icon: Icon }) => (
            <li className="panel flywheel-item" key={title}>
              <span className="feature-icon"><Icon size={22} aria-hidden /></span>
              <h3>{title}</h3><p>{details}</p>
            </li>
          ))}
        </ol>
      </section>
      <section id="bot-permissions" className="page-shell scroll-mt-24 pt-14" aria-labelledby="permissions-title">
        <div className="section-title">
          <span className="eyebrow"><ShieldCheck size={16} aria-hidden /> สิทธิ์ Discord</span>
          <h2 id="permissions-title">สิทธิ์ที่ Prism ขอ</h2>
          <p>ใบเชิญ Prism ไม่ขอสิทธิ์ Administrator ผู้ดูแลเซิร์ฟเวอร์ปรับสิทธิ์และบทบาทให้เหมาะกับชุมชนได้ใน Discord</p>
        </div>
        <div className="mt-6 grid gap-3 md:grid-cols-3">
          {permissionGroups.map(({ title, detail, icon: Icon }) => (
            <article className="panel" key={title}>
              <span className="feature-icon"><Icon size={20} aria-hidden /></span>
              <h3 className="mb-2 mt-3 text-base font-semibold">{title}</h3>
              <p className="muted text-sm leading-relaxed">{detail}</p>
            </article>
          ))}
        </div>
        <Link href="/commands" className="mt-5 inline-flex min-h-11 items-center gap-2 text-sm font-semibold text-cyan-100 underline-offset-4 hover:underline">ดูสิทธิ์ของแต่ละคำสั่ง <ArrowRight size={16} aria-hidden /></Link>
      </section>
      <Pricing supportInvite={supportInvite} />
      <HomeFaq supportInvite={supportInvite} />
    </main>
  )
}

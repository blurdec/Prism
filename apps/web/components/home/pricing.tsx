import Link from 'next/link'
import { ArrowUpRight, Check, Clock3, Gem, Vote, Zap } from 'lucide-react'
import { DiscordSupportLink } from '@/components/shell/discord-support-link'

const plans = [
  {
    id: 'free', name: 'Free', audience: 'เริ่มต้นฟรี', price: '฿0', period: '/ ตลอดชีพ',
    description: 'ครบทุกฟีเจอร์หลักสำหรับเริ่มต้นดูแลชุมชน',
    icon: Zap,
    features: [
      'ระบบเปิดเพลงคุณภาพมาตรฐานและคิวเพลง',
      'จัดห้องอัตโนมัติและเปลี่ยนชื่อห้องสถิติ',
      'ระบบทิกเก็ตซัพพอร์ตสูงสุด 1 หมวดหมู่',
      'รับเครดิตรายวัน เล่นมินิเกม และสุ่มการ์ดสะสม',
    ],
  },
  {
    id: 'voter', name: 'Voter', audience: 'สายโหวตสนับสนุน', price: 'ฟรี', period: 'โหวตทุก 12 ชม.',
    description: 'ปลดล็อกลูกเล่นเสริมเพียงกดโหวตให้บอท',
    icon: Vote,
    features: [
      'ทุกสิทธิ์ในแพ็กเกจ Free',
      'ปลดล็อกฟิลเตอร์เสียง Bassboost, Nightcore และ 8D',
      'โบนัสเครดิตรายวันเพิ่ม +50%',
      'ลดคูลดาวน์มินิเกมและการสุ่มการ์ด',
    ],
  },
  {
    id: 'pro', name: 'Prism Pro', audience: 'สำหรับเซิร์ฟเวอร์จัดเต็ม', price: 'เร็วๆ นี้', period: null,
    description: 'ยกระดับประสบการณ์เสียงและระบบจัดการขั้นสูง',
    icon: Gem,
    features: [
      'ทุกสิทธิ์ในแพ็กเกจ Free และ Voter',
      'เปิดเพลงต่อเนื่อง 24/7 ในห้องเสียง',
      'เสียงระดับ Hi-Res และบันทึกเพลย์ลิสต์ส่วนตัวได้ไม่จำกัด',
      'ทิกเก็ตไม่จำกัดหมวดหมู่ พร้อม Transcript บันทึกประวัติแชท',
      'ตรา Supporter และสิทธิ์เข้าถึงการ์ดลิมิเต็ดก่อนใคร',
    ],
  },
] as const

function configuredVoteUrl() {
  try {
    const url = new URL(process.env.NEON_TOP_GG_URL?.trim() ?? '')
    if (url.origin !== 'https://top.gg' || url.username || url.password || url.search || url.hash
      || !/^\/bot\/[1-9]\d{0,19}\/vote\/?$/.test(url.pathname)) return null
    return url.href
  } catch {
    return null
  }
}

export function Pricing({ supportInvite }: { supportInvite: string | null }) {
  const voteUrl = configuredVoteUrl()

  return (
    <section id="pricing" className="page-shell scroll-mt-24 pt-14" aria-labelledby="pricing-title">
      <header className="section-title">
        <h2 id="pricing-title">แพ็กเกจ Prism</h2>
        <p>ฟีเจอร์หลักอยู่ในแผนฟรี ส่วนสิทธิ์จากการโหวตและ Prism Pro เป็นแผนเปิดตัวในอนาคต</p>
      </header>
      <ul className="mt-6 grid gap-4 lg:grid-cols-3">
        {plans.map(({ id, name, audience, price, period, description, icon: Icon, features }) => (
          <li key={id} className={`panel flex min-w-0 flex-col ${id === 'pro' ? 'prism-pro-plan' : ''}`}>
            <div className="mb-4 flex items-center justify-between gap-2">
              <span className="feature-icon"><Icon size={20} aria-hidden /></span>
              {(id === 'pro' || (id === 'voter' && !voteUrl)) &&
                <span className="inline-flex items-center gap-1 rounded-full border border-indigo-300/25 bg-indigo-500/12 px-2.5 py-1 text-xs text-indigo-100">
                  <Clock3 size={13} aria-hidden /> เร็วๆ นี้
                </span>}
            </div>
            <h3 className="text-2xl font-bold">{name}</h3>
            <p className="muted mt-1 text-sm">{audience}</p>
            <p className="mt-6 flex flex-wrap items-baseline gap-2">
              <strong className="text-3xl font-bold tracking-tight text-zinc-100">{price}</strong>
              {period && <span className="muted text-sm">{period}</span>}
            </p>
            <p className="muted mt-2 lg:min-h-12">{description}</p>
            <ul className="mt-5 space-y-3 border-t border-white/10 pt-5">
              {features.map(feature => (
                <li className="flex items-start gap-2.5 text-sm" key={feature}>
                  <Check size={17} aria-hidden className="mt-0.5 shrink-0 text-cyan-200" />
                  <span>{feature}</span>
                </li>
              ))}
            </ul>
            <div className="mt-auto pt-6">
              {id === 'free'
                ? <Link href="/invite" prefetch={false} className="button button-primary w-full">เชิญบอทใช้งานฟรี <ArrowUpRight size={16} aria-hidden /></Link>
                : id === 'voter'
                  ? voteUrl
                    ? <a href={voteUrl} target="_blank" rel="noopener noreferrer" className="button w-full">โหวตให้ Prism <ArrowUpRight size={16} aria-hidden /></a>
                    : <button type="button" className="button w-full" disabled>โหวตให้ Prism</button>
                  : supportInvite
                    ? <DiscordSupportLink href={supportInvite} className="button w-full">ติดตามอัปเดตใน Support Server</DiscordSupportLink>
                    : <button type="button" className="button w-full" disabled>ติดตามอัปเดตใน Support Server</button>}
            </div>
          </li>
        ))}
      </ul>
      <p className="muted mt-4 text-sm">
        รายการข้างต้นแสดงสิทธิ์ตามแผน ฟีเจอร์ที่เปิดใช้บน Discord อาจแตกต่างตามโมดูล
        <Link href="/commands" className="ml-2 text-cyan-200 underline-offset-4 hover:underline">ดูสถานะในคู่มือคำสั่ง</Link>
      </p>
    </section>
  )
}

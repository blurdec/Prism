import { getLocale } from '@/lib/site-locale'
import { pageMetadata } from '@/lib/site-metadata'
import Link from '@/components/i18n/link'
import { StatusBoard } from './status-board'

const copy = {
  th: {
    title: 'สถานะระบบ',
    description: 'ตรวจการตอบสนองและเวลาแฝงของเว็บ Prism, Discord HTTP Interactions, Supabase DB, Supabase Auth และ Lavalink',
    eyebrow: 'สถานะ Prism',
    intro: 'ดูผลตรวจการตอบสนองล่าสุดของบริการ Prism และระยะเวลาที่เซิร์ฟเวอร์ใช้ทดสอบการเชื่อมต่อ',
  },
  en: {
    title: 'System status',
    description: 'Check availability and latency for the Prism website, Discord HTTP Interactions, Supabase DB, Supabase Auth, and Lavalink.',
    eyebrow: 'Prism status',
    intro: 'See the latest availability checks for Prism services and how long each connection took to respond.',
  },
}

export async function generateMetadata() {
  const locale = await getLocale()
  const { title, description } = copy[locale]
  return pageMetadata({ title, description, path: '/status', locale })
}

export default async function StatusPage() {
  const locale = await getLocale()
  const t = copy[locale]
  return (
    <main className="page"><div className="wrap">
      <div className="crumb"><Link href="/">{locale === 'th' ? 'หน้าแรก' : 'Home'}</Link><span>›</span><span>{locale === 'th' ? 'สถานะ' : 'Status'}</span></div>
      <div className="ph1"><div><p className="m">PRISM STATUS</p><h1>{locale === 'th' ? <>สถานะ<span>ระบบ</span></> : <>System <span>status</span></>}</h1><p className="lead">{t.intro}</p></div></div>
      <StatusBoard />
    </div></main>
  )
}

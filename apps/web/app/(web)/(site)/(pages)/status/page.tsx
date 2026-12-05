import { getLocale } from '@/lib/site-locale'
import { pageMetadata } from '@/lib/site-metadata'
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
  const t = copy[await getLocale()]
  return (
    <main className="page-shell pb-16">
      <header className="page-head">
        <p className="eyebrow">{t.eyebrow}</p>
        <h1>{t.title}</h1>
        <p>{t.intro}</p>
      </header>
      <StatusBoard />
    </main>
  )
}

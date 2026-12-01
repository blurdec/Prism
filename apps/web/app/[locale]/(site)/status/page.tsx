import { Activity } from 'lucide-react'
import { getLocale } from '@/lib/i18n'
import { pageMetadata } from '@/lib/site-metadata'
import { StatusBoard } from './status-board'

type Props = { params: Promise<{ locale: string }> }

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

export async function generateMetadata({ params }: Props) {
  const locale = await getLocale(params)
  const { title, description } = copy[locale]
  return pageMetadata({ title, description, path: '/status', locale })
}

export default async function StatusPage({ params }: Props) {
  const t = copy[await getLocale(params)]
  return (
    <main className="page-shell py-10 sm:py-14">
      <header className="max-w-3xl">
        <p className="eyebrow mb-3"><Activity size={15} aria-hidden /> {t.eyebrow}</p>
        <h1 className="text-4xl font-bold tracking-tight sm:text-5xl">{t.title}</h1>
        <p className="muted mt-4 max-w-2xl text-sm leading-relaxed sm:text-base">{t.intro}</p>
      </header>
      <StatusBoard />
    </main>
  )
}

import { getLocale } from '@/lib/site-locale'
import { localize } from '@/lib/i18n'
import { pageMetadata } from '@/lib/site-metadata'
import { ArrowUpRight } from 'lucide-react'
import { CommandDirectory } from '@/components/commands/command-directory'

export async function generateMetadata() {
  const locale = await getLocale()
  return pageMetadata({
    locale, path: '/commands',
    title: localize(locale, 'คู่มือคำสั่ง Discord', 'Discord Command Guide'),
    description: localize(locale, 'ค้นหาคำสั่ง Prism ดูตัวอย่าง สิทธิ์ Discord และคูลดาวน์ของแต่ละคำสั่ง', 'Find Prism commands, examples, Discord permissions, and cooldowns.'),
  })
}

export default async function CommandsPage() {
  const locale = await getLocale()
  const t = (th: string, en: string) => localize(locale, th, en)
  return (
    <main className="page-shell pb-20">
      <header className="page-head grid items-end gap-7 lg:grid-cols-[minmax(0,1fr)_20rem] lg:gap-12">
        <div>
          <p className="eyebrow">{t('เอกสาร Prism', 'Prism Docs')}</p>
          <h1>{t('คู่มือคำสั่ง Discord', 'Discord Command Guide')}</h1>
          <p>{t('ค้นหาคำสั่งในแต่ละหมวด ดูวิธีใช้ สิทธิ์ Discord และระยะเวลาที่ต้องรอก่อนใช้ซ้ำ', 'Browse commands by category to see examples, Discord permissions, and how long you must wait to use them again.')}</p>
        </div>
        <div className="panel p-4!">
          <p className="text-sm font-medium">{t('ลองในเซิร์ฟเวอร์ทดสอบ', 'Try in a test server')}</p>
          <code className="mt-2 block font-mono text-[.9375rem] text-[#c7d2fe]">/prism-status</code>
          <p className="muted mt-2 text-sm leading-relaxed">{t('ใช้ได้หลังลงทะเบียนคำสั่งในเซิร์ฟเวอร์ทดสอบ', 'Available once the command is registered in a test server.')}</p>
        </div>
      </header>

      <CommandDirectory />

      <footer className="muted mt-10 flex flex-wrap items-center gap-2 border-t border-(--border) pt-5 text-sm">
        <a className="text-link inline-flex items-center gap-1.5" href="https://docs.discord.com/developers/topics/permissions">
          {t('คู่มือสิทธิ์ Discord', 'Discord permissions guide')} <ArrowUpRight size={15} aria-hidden="true" />
        </a>
      </footer>
    </main>
  )
}

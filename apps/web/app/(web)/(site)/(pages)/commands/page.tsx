import { getLocale } from '@/lib/site-locale'
import { localize } from '@/lib/i18n'
import { pageMetadata } from '@/lib/site-metadata'
import Link from '@/components/i18n/link'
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
    <main className="page"><div className="wrap">
      <div className="crumb"><Link href="/">{t('หน้าแรก', 'Home')}</Link><span>›</span><span>{t('คำสั่ง', 'Commands')}</span></div>
      <div className="ph1">
        <div><p className="m">PRISM DOCS // COMMAND GUIDE</p><h1>{t('คู่มือ', 'Discord')} <span>{t('คำสั่ง Discord', 'command guide')}</span></h1>
          <p className="lead">{t('ดูคำสั่งแต่ละหมวด พร้อมตัวอย่าง สิทธิ์ Discord และระยะเวลาที่ต้องรอก่อนใช้ซ้ำ', 'Browse commands by category to see examples, Discord permissions, and how long you must wait to use them again.')}</p></div>
        <div className="panel" style={{ padding: '14px 18px' }}><span className="m">{t('ลองในเซิร์ฟเวอร์ทดสอบ', 'TRY IN A TEST SERVER')}</span><div style={{ font: '500 18px var(--mono)', color: 'var(--cy)', marginTop: 4 }}>/status</div></div>
      </div>
      <CommandDirectory />
      <p className="note" style={{ marginTop: 18 }}><a className="underline" href="https://docs.discord.com/developers/topics/permissions">{t('คู่มือสิทธิ์ Discord', 'Discord permissions guide')} ↗</a></p>
    </div></main>
  )
}

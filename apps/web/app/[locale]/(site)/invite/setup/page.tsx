import Link from '@/components/i18n/link'
import { getLocale, localize } from '@/lib/i18n'
import { KeyRound } from 'lucide-react'
import { pageMetadata } from '@/lib/site-metadata'

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }) {
  const locale = await getLocale(params)
  return pageMetadata({
    title: localize(locale, 'เชื่อมต่อ Discord', 'Discord setup'),
    description: localize(locale, 'สถานะลิงก์เชิญ Prism เข้า Discord', 'See the status of the Prism Discord invite.'),
    path: '/invite/setup', locale, index: false,
  })
}

export default async function InviteSetupPage({ params }: { params: Promise<{ locale: string }> }) {
  const locale = await getLocale(params)
  const t = (th: string, en: string) => localize(locale, th, en)
  return (
    <main className="page-shell py-12 sm:py-20">
      <section className="panel max-w-2xl px-6 py-8 sm:px-9">
        <p className="eyebrow mb-3"><KeyRound size={15} aria-hidden /> {t('ตั้งค่า Discord', 'Discord setup')}</p>
        <h1 className="text-3xl font-semibold sm:text-4xl">{t('ยังเปิดลิงก์เชิญ Prism ไม่ได้', 'The Prism invite is unavailable')}</h1>
        <p className="muted mt-4 leading-relaxed">{t('เวอร์ชันนี้ยังไม่มี Discord Application ID คุณสามารถดูแดชบอร์ดพรีวิวและลองใช้งานฟีเจอร์ตัวอย่างได้', 'The Discord Application ID hasn’t been set. You can explore the dashboard and try the preview features.')}</p>
        <div className="mt-5 rounded-xl border border-indigo-300/20 bg-indigo-400/8 p-4 text-sm">
          <h2 className="text-base font-semibold">{t('สำหรับผู้ดูแล Prism', 'For Prism maintainers')}</h2>
          <p className="muted mt-2 leading-relaxed">
            {t('คัดลอก Application ID จากหน้า General Information ใน Discord Developer Portal จากนั้นตั้งค่า', 'Copy the Application ID from General Information in the Discord Developer Portal. Set')}
            {' '}<code className="break-all font-mono text-cyan-200">DISCORD_APPLICATION_ID</code>{' '}
            {t('ใน Environment Variables ของโปรเจกต์ Vercel แล้ว deploy ใหม่', 'in the Vercel project environment and redeploy.')}
          </p>
        </div>
        <div className="mt-7 flex flex-wrap gap-3">
          <Link className="button button-primary min-h-11" href="/dashboard">{t('เปิดแดชบอร์ด', 'Open dashboard')}</Link>
          <Link className="button min-h-11" href="/">{t('กลับหน้าหลัก', 'Back to home')}</Link>
        </div>
      </section>
    </main>
  )
}

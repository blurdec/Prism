import '../../../../premium.css'
import Link from '@/components/i18n/link'
import { PremiumPlans } from '@/components/premium/premium-plans'
import { getDashboard } from '@/lib/dashboard'
import { localize } from '@/lib/i18n'
import { limits, premiumFeatures, premiumPrice, trialDays } from '@/lib/premium/plans'
import { paymentsOpen } from '@/lib/premium/orders'
import { getLocale } from '@/lib/site-locale'
import { pageMetadata } from '@/lib/site-metadata'

export async function generateMetadata() {
  const locale = await getLocale()
  return pageMetadata({
    title: 'Prism Premium',
    description: localize(locale, `ทดลอง Prism Premium ฟรี ${trialDays} วัน แล้ว ${premiumPrice.monthly} บาทต่อเดือน`, `Try Prism Premium free for ${trialDays} days, then ${premiumPrice.monthly} THB a month.`),
    path: '/plans', locale,
  })
}

export default async function PlansPage() {
  const locale = await getLocale()
  const t = (th: string, en: string) => localize(locale, th, en)
  const data = await getDashboard(undefined, locale, false).catch(() => null)
  const live = data?.mode === 'live' && !!data.viewer
  const guilds = live ? data.guilds.filter(guild => guild.botPresence === 'installed').map(({ id, name, iconUrl }) => ({ id, name, iconUrl })) : []
  return <main className="page pp"><div className="wrap">
    <div className="crumb"><Link href="/">{t('หน้าแรก', 'Home')}</Link><span>›</span><span>Premium</span></div>
    <div className="ph1">
      <div>
        <p className="m">PRISM PREMIUM // {premiumPrice.monthly} THB {t('ต่อเดือน', 'PER MONTH')}</p>
        <h1>{t('ปลดล็อก ', 'Unlock the ')}<span>{t('สเปกตรัมเต็ม', 'full spectrum')}</span></h1>
        <p className="lead">{t(`ทุกอย่างที่ใช้อยู่ยังฟรีเหมือนเดิม Premium เพิ่มโควตาและของพิเศษให้ทั้งเซิร์ฟเวอร์ ทดลองฟรี ${trialDays} วัน ไม่ต้องใส่บัตร`,
          `Everything you use today stays free. Premium raises the limits and adds extras for the whole server. Try it free for ${trialDays} days, no card needed.`)}</p>
      </div>
    </div>
    <PremiumPlans locale={locale} guilds={guilds} signedIn={live} features={premiumFeatures} limits={limits} price={premiumPrice} trialDays={trialDays} payments={paymentsOpen()} />
  </div></main>
}

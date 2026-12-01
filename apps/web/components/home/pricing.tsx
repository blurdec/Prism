import Link from '@/components/i18n/link'
import { localize, type Locale } from '@/lib/i18n'
import { ArrowUpRight, Check, Clock3, Gem, Vote, Zap } from 'lucide-react'
import { DiscordSupportLink } from '@/components/shell/discord-support-link'
import { VoteLink } from '@/components/shell/vote-link'

const plans = [
  {
    id: 'free', name: 'Free', audience: { th: 'เริ่มต้นฟรี', en: 'For getting started' }, price: { th: '฿0', en: 'THB 0' }, period: { th: '/ ตลอดชีพ', en: '/ forever' },
    description: { th: 'ครบทุกฟีเจอร์หลักสำหรับเริ่มต้นดูแลชุมชน', en: 'Core features to start managing your community' },
    icon: Zap,
    features: [
      { th: 'ระบบเปิดเพลงคุณภาพมาตรฐานและคิวเพลง', en: 'Standard-quality music playback and queues' },
      { th: 'จัดห้องอัตโนมัติและเปลี่ยนชื่อห้องสถิติ', en: 'Automatic channel setup and stats channel updates' },
      { th: 'ระบบทิกเก็ตซัพพอร์ตสูงสุด 1 หมวดหมู่', en: 'Support tickets in one category' },
      { th: 'รับเครดิตรายวัน เล่นมินิเกม และสุ่มการ์ดสะสม', en: 'Daily credits, mini-games, and collectible card draws' },
    ],
  },
  {
    id: 'voter', name: 'Voter', audience: { th: 'สายโหวตสนับสนุน', en: 'For community voters' }, price: { th: 'ฟรี', en: 'Free' }, period: { th: 'โหวตทุก 12 ชม.', en: 'Vote every 12 hours' },
    description: { th: 'สิทธิ์เพิ่มเติมตามแผนสำหรับสมาชิกที่โหวตให้บอท', en: 'Planned extras for members who vote for the bot' },
    icon: Vote,
    features: [
      { th: 'ทุกสิทธิ์ในแพ็กเกจ Free', en: 'Everything in Free' },
      { th: 'ปลดล็อกฟิลเตอร์เสียง Bassboost, Nightcore และ 8D', en: 'Bassboost, Nightcore, and 8D audio filters' },
      { th: 'โบนัสเครดิตรายวันเพิ่ม +50%', en: '50% more daily credits' },
      { th: 'ลดคูลดาวน์มินิเกมและการสุ่มการ์ด', en: 'Shorter mini-game and card draw cooldowns' },
    ],
  },
  {
    id: 'pro', name: 'Prism Pro', audience: { th: 'สำหรับเซิร์ฟเวอร์จัดเต็ม', en: 'For established communities' }, price: { th: 'เร็วๆ นี้', en: 'Coming soon' }, period: null,
    description: { th: 'ยกระดับประสบการณ์เสียงและระบบจัดการขั้นสูง', en: 'Enhanced audio and advanced server management' },
    icon: Gem,
    features: [
      { th: 'ทุกสิทธิ์ในแพ็กเกจ Free และ Voter', en: 'Everything in Free and Voter' },
      { th: 'เปิดเพลงต่อเนื่อง 24/7 ในห้องเสียง', en: '24/7 music in voice channels' },
      { th: 'เสียงระดับ Hi-Res และบันทึกเพลย์ลิสต์ส่วนตัวได้ไม่จำกัด', en: 'High-resolution audio and unlimited personal playlists' },
      { th: 'ทิกเก็ตไม่จำกัดหมวดหมู่ พร้อม Transcript บันทึกประวัติแชท', en: 'Unlimited ticket categories and chat transcripts' },
      { th: 'ตรา Supporter และสิทธิ์เข้าถึงการ์ดลิมิเต็ดก่อนใคร', en: 'Supporter badge and early access to limited-edition cards' },
    ],
  },
] as const

export function Pricing({ supportInvite, voteUrl, locale }: { supportInvite: string | null; voteUrl: string | null; locale: Locale }) {
  const t = (th: string, en: string) => localize(locale, th, en)

  return (
    <section id="pricing" className="page-shell scroll-mt-24 pt-10 sm:pt-14" aria-labelledby="pricing-title">
      <header className="section-title">
        <h1 id="pricing-title" className="mb-3 text-4xl font-bold tracking-tight sm:text-5xl">{t('แพ็กเกจ Prism', 'Prism plans')}</h1>
        <p>{t('ฟีเจอร์หลักอยู่ในแผนฟรี ส่วนสิทธิ์จากการโหวตและ Prism Pro เป็นแผนเปิดตัวในอนาคต', 'Core features are part of the Free plan. Voting benefits and Prism Pro are planned.')}</p>
      </header>
      <ul className="mt-6 grid gap-4 lg:grid-cols-3">
        {plans.map(({ id, name, audience, price, period, description, icon: Icon, features }) => (
          <li key={id} className={`panel flex min-w-0 flex-col ${id === 'pro' ? 'prism-pro-plan' : ''}`}>
            <div className="mb-4 flex items-center justify-between gap-2">
              <span className="feature-icon"><Icon size={20} aria-hidden /></span>
              {id !== 'free' &&
                <span className="inline-flex items-center gap-1 rounded-full border border-indigo-300/25 bg-indigo-500/12 px-2.5 py-1 text-xs text-indigo-100">
                  <Clock3 size={13} aria-hidden /> {t('เร็วๆ นี้', 'Coming soon')}
                </span>}
            </div>
            <h2 className="text-2xl font-bold">{name}</h2>
            <p className="muted mt-1 text-sm">{audience[locale]}</p>
            <p className="mt-6 flex flex-wrap items-baseline gap-2">
              <strong className="text-3xl font-bold tracking-tight text-zinc-100">{price[locale]}</strong>
              {period && <span className="muted text-sm">{period[locale]}</span>}
            </p>
            <p className="muted mt-2 lg:min-h-12">{description[locale]}</p>
            <ul className="mt-5 space-y-3 border-t border-white/10 pt-5">
              {features.map(feature => (
                <li className="flex items-start gap-2.5 text-sm" key={feature.th}>
                  <Check size={17} aria-hidden className="mt-0.5 shrink-0 text-cyan-200" />
                  <span>{feature[locale]}</span>
                </li>
              ))}
            </ul>
            <div className="mt-auto pt-6">
              {id === 'free'
                ? <Link href="/invite" prefetch={false} className="button button-primary w-full">{t('เชิญบอทใช้งานฟรี', 'Invite Prism for free')} <ArrowUpRight size={16} aria-hidden /></Link>
                : id === 'voter'
                  ? <>
                      <p className="muted mb-2 text-xs">{voteUrl
                        ? t('สิทธิ์จากการโหวต Prism ยังอยู่ในแผน', 'Prism voting rewards are planned.')
                        : t('Prism ยังไม่มีลิงก์โหวตที่ยืนยันแล้ว', 'Prism does not have a verified voting link yet.')}</p>
                      <VoteLink href={voteUrl} locale={locale} className="button w-full">
                        {t('โหวตบน Top.gg', 'Vote on Top.gg')}
                      </VoteLink>
                    </>
                  : supportInvite
                    ? <DiscordSupportLink href={supportInvite} className="button w-full">{t('ติดตามอัปเดตใน Support Server', 'Follow updates in the support server')}</DiscordSupportLink>
                    : <Link href="/faq#support" className="button w-full">{t('ดูช่องทางติดตามอัปเดต', 'See where to get updates')}</Link>}
            </div>
          </li>
        ))}
      </ul>
      <p className="muted mt-4 text-sm">
        {t('รายการข้างต้นแสดงสิทธิ์ตามแผน ฟีเจอร์ที่เปิดใช้บน Discord อาจแตกต่างตามโมดูล', 'These are the planned benefits. Availability on Discord may vary by module.')}
        <Link href="/commands" className="ml-2 text-cyan-200 underline-offset-4 hover:underline">{t('ดูสถานะในคู่มือคำสั่ง', 'Check the command guide')}</Link>
      </p>
    </section>
  )
}

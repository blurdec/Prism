import { Pricing } from '@/components/home/pricing'
import { readSupportInvite } from '@/lib/discord/support-invite'
import { readVoteUrl } from '@/lib/discord/vote-url'
import { getLocale } from '@/lib/i18n'
import { pageMetadata } from '@/lib/site-metadata'

type Props = { params: Promise<{ locale: string }> }

const copy = {
  th: {
    title: 'แพ็กเกจและสิทธิ์',
    description: 'เปรียบเทียบแผน Free, Voter และ Prism Pro พร้อมดูสิทธิ์ที่วางแผนไว้สำหรับชุมชน Discord',
  },
  en: {
    title: 'Plans and benefits',
    description: 'Compare Prism Free, Voter, and Pro and see the benefits planned for Discord communities.',
  },
}

export async function generateMetadata({ params }: Props) {
  const locale = await getLocale(params)
  return pageMetadata({ ...copy[locale], path: '/premium', locale })
}

export default async function PremiumPage({ params }: Props) {
  const locale = await getLocale(params)
  return (
    <main className="pb-10 sm:pb-14">
      <Pricing supportInvite={readSupportInvite()} voteUrl={readVoteUrl()} locale={locale} />
    </main>
  )
}

import { Pricing } from '@/components/home/pricing'
import { readSupportInvite } from '@/lib/discord/support-invite'
import { pageMetadata } from '@/lib/site-metadata'

export const metadata = pageMetadata({
  title: 'แพ็กเกจและสิทธิ์',
  description: 'เปรียบเทียบแผน Free, Voter และ Prism Pro พร้อมดูสิทธิ์ที่วางแผนไว้สำหรับชุมชน Discord',
  path: '/premium',
})

export default function PremiumPage() {
  return (
    <main className="pb-10 sm:pb-14">
      <Pricing supportInvite={readSupportInvite()} />
    </main>
  )
}

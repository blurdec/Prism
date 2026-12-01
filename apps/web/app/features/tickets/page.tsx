import { TranscriptDemo } from '@/components/dashboard/transcript-demo'
import { FeatureDetail } from '@/components/features/feature-detail'
import { TicketsPreview } from '@/components/features/feature-preview'
import { pageMetadata } from '@/lib/site-metadata'

export const metadata = pageMetadata({
  title: 'ระบบทิกเก็ต Discord',
  description: 'ดูพรีวิวห้องช่วยเหลือส่วนตัว การรับเรื่อง และการดาวน์โหลดประวัติทิกเก็ต Prism',
  path: '/features/tickets',
})

export default function TicketsPage() {
  return (
    <FeatureDetail feature="tickets" preview={<TicketsPreview />}>
      <section id="ticket-transcript" className="scroll-mt-24" aria-labelledby="transcript-preview">
        <h2 id="transcript-preview" className="mb-3 text-xl font-semibold">ทดลองใช้งานประวัติทิกเก็ต</h2>
        <TranscriptDemo />
      </section>
    </FeatureDetail>
  )
}

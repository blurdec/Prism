import { TranscriptDemo } from '@/components/dashboard/transcript-demo'
import { FeatureDetail } from '@/components/features/feature-detail'
import { TicketsPreview } from '@/components/features/feature-preview'
import { getLocale, localize } from '@/lib/i18n'
import { pageMetadata } from '@/lib/site-metadata'

type PageProps = { params: Promise<{ locale: string }> }

export async function generateMetadata({ params }: PageProps) {
  const locale = await getLocale(params)
  return pageMetadata({
    locale,
    title: localize(locale, 'ระบบทิกเก็ต Discord', 'Discord support tickets'),
    description: localize(locale, 'ดูพรีวิวห้องช่วยเหลือส่วนตัว การรับเรื่อง และการดาวน์โหลดประวัติทิกเก็ต Prism', 'Preview private support channels, staff triage, and ticket transcript downloads with Prism.'),
    path: '/features/tickets',
  })
}

export default async function TicketsPage({ params }: PageProps) {
  const locale = await getLocale(params)
  return (
    <FeatureDetail locale={locale} feature="tickets" preview={<TicketsPreview locale={locale} />}>
      <section id="ticket-transcript" className="scroll-mt-24" aria-labelledby="transcript-preview">
        <h2 id="transcript-preview" className="mb-3 text-xl font-semibold">{localize(locale, "ทดลองใช้งานประวัติทิกเก็ต", "Try a ticket transcript")}</h2>
        <TranscriptDemo />
      </section>
    </FeatureDetail>
  )
}

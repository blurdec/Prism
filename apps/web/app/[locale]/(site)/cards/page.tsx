import { getLocale, localize } from '@/lib/i18n'
import { pageMetadata } from '@/lib/site-metadata'
import { CardCodex } from "@/components/cards/card-codex";

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }) {
  const locale = await getLocale(params)
  return pageMetadata({
    locale, path: '/cards',
    title: localize(locale, 'คลังการ์ดสะสม', 'Card Codex'),
    description: localize(locale, 'สำรวจการ์ด Prism ดูอัตราการออก และทดลองเปิดแพ็ก', 'Browse Prism cards, see drop rates, and open demo packs.'),
  })
}

export default function CardsPage() {
  return <CardCodex />;
}

import { getLocale, localize } from '@/lib/i18n'
import { pageMetadata } from '@/lib/site-metadata'
import { CardCodex } from "@/components/cards/card-codex";

export function generateMetadata() {
  const locale = getLocale()
  return pageMetadata({
    locale, path: '/cards',
    title: localize(locale, 'คลังการ์ดสะสม', 'Card Codex'),
    description: localize(locale, 'สำรวจการ์ด Prism ดูอัตราการออก และทดลองเปิดแพ็ก', 'Browse the Prism card catalog and reference drop rates.'),
  })
}

export default function CardsPage() {
  return <CardCodex />;
}

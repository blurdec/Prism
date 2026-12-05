import { getLocale } from '@/lib/site-locale'
import { localize } from '@/lib/i18n'
import { pageMetadata } from '@/lib/site-metadata'
import { CardCodex } from "@/components/cards/card-codex";

export async function generateMetadata() {
  const locale = await getLocale()
  return pageMetadata({
    locale, path: '/cards',
    title: localize(locale, 'คลังการ์ดสะสม', 'Card Codex'),
    description: localize(locale, 'สำรวจการ์ด Prism ดูอัตราการออก และทดลองเปิดแพ็ก', 'Browse the Prism card catalog and reference drop rates.'),
  })
}

export default async function CardsPage() {
  return <CardCodex />;
}

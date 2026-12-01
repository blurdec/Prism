import { pageMetadata } from '@/lib/site-metadata'
import { CardCodex } from "../../components/cards/card-codex";

export const metadata = pageMetadata({ title: 'คลังการ์ดสะสม', description: 'สำรวจการ์ด Prism ดูอัตราการออก และทดลองเปิดแพ็ก', path: '/cards' })

export default function CardsPage() {
  return <CardCodex />;
}

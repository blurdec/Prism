import type { CSSProperties } from 'react'
import Link from 'next/link'
import { ArrowRight, Layers3 } from 'lucide-react'
import { CardArt } from '@/components/cards/card-art'
import { cardPool, categories, rarityDetails } from '@/components/cards/catalog'

const cards = cardPool.filter(({ id }) => id === 'N-003' || id === 'N-007' || id === 'N-008')

export function CardShowcase() {
  return (
    <section className="page-shell pt-14" aria-labelledby="card-showcase-title">
      <header className="section-title flex flex-wrap items-end justify-between gap-4">
        <div>
          <span className="eyebrow"><Layers3 size={16} aria-hidden /> การ์ดสะสม</span>
          <h2 id="card-showcase-title">สำรวจการ์ดแรร์ของ Prism</h2>
        </div>
        <Link href="/cards" className="button">ดูคลังการ์ดทั้งหมด <ArrowRight size={16} aria-hidden /></Link>
      </header>
      <ul className="mt-6 grid gap-4 sm:grid-cols-3">
        {cards.map(card => {
          const rarity = rarityDetails[card.rarity]
          return (
            <li className="prism-showcase-card" key={card.id} style={{ '--card-rarity': rarity.color } as CSSProperties}>
              <div className="relative isolate aspect-[240/168] overflow-hidden">
                <CardArt card={card} className="block size-full" />
                <span className="prism-showcase-rarity">{rarity.label}</span>
              </div>
              <div className="px-4 py-4">
                <h3 className="text-lg font-semibold">{card.name}</h3>
                <p className="muted mt-1 text-sm">{card.thai} · {categories[card.category]}</p>
              </div>
            </li>
          )
        })}
      </ul>
    </section>
  )
}

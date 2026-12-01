import { localize, type Locale } from '@/lib/i18n'
import type { CSSProperties } from 'react'
import { CardArt } from '@/components/cards/card-art'
import { cardPool, cardCategoryLabel, rarityDetails } from '@/components/cards/catalog'

const cards = cardPool.filter(({ id }) => id === 'N-003' || id === 'N-007' || id === 'N-008')

export function CardShowcase({ locale }: { locale: Locale }) {
  return (
    <ul aria-label={localize(locale, 'ตัวอย่างการ์ดสะสม', 'Sample collectible cards')} className="grid min-w-0 grid-cols-2 gap-2 min-[370px]:grid-cols-3 sm:gap-3">
      {cards.map(card => {
        const rarity = rarityDetails[card.rarity]
        return (
          <li className="prism-showcase-card" key={card.id} style={{ '--card-rarity': rarity.color } as CSSProperties}>
            <div className="relative isolate aspect-[240/168] overflow-hidden">
              <CardArt card={card} className="block size-full" />
              <span className="prism-showcase-rarity">{rarity.label}</span>
            </div>
            <div className="px-2.5 py-3 sm:px-3">
              <p className="text-sm font-semibold">{card.name}</p>
              <p className="muted mt-1 text-xs">{locale === 'th' && <>{card.thai} · </>}{cardCategoryLabel(card.category, locale)}</p>
            </div>
          </li>
        )
      })}
    </ul>
  )
}

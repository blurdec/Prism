"use client";

import { Layers3, Search, Sparkles } from "lucide-react";
import { useLocale } from "@/components/i18n/locale-provider";
import { localize } from "@/lib/i18n";
import { type CSSProperties, useRef, useState } from "react";
import { CardArt } from "./card-art";
import {
  cardOdds, cardPool, categories, packOdds, rarities, rarityDetails,
  cardCategoryLabel, cardDescription, cardRarityLabel,
  type Category, type Pack, type Rarity,
} from "./catalog";
import styles from "./card-codex.module.css";
import { accentTitle } from "@/components/fui/accent-title";

const packs = { holo: "Holo", prism: "Prism" } as const;
const percent = {
  th: new Intl.NumberFormat("th-TH", { style: "percent", maximumFractionDigits: 2 }),
  en: new Intl.NumberFormat("en", { style: "percent", maximumFractionDigits: 2 }),
};

export function CardCodex() {
  const locale = useLocale();
  const t = (th: string, en: string) => localize(locale, th, en);
  const searchRef = useRef<HTMLInputElement>(null);
  const displayOdds = (chance: number) => percent[locale].format(chance / 100);
  const [pack, setPack] = useState<Pack>("holo");
  const [query, setQuery] = useState("");
  const [rarity, setRarity] = useState<Rarity | "all">("all");
  const [category, setCategory] = useState<Category | "all">("all");
  const search = query.trim().normalize("NFC").toLowerCase();
  const filtered = cardPool.filter((card) =>
    (rarity === "all" || card.rarity === rarity) &&
    (category === "all" || card.category === category) &&
    [card.id, card.name, card.thai, card.description, card.descriptionEn].join(" ").normalize("NFC").toLowerCase().includes(search)
  );

  return (
    <main className={`page-shell ${styles.codex}`}>
      <header className={styles.pageHeader}>
        <div className="eyebrow"><Layers3 size={15} aria-hidden="true" /> Prism</div>
        <h1>{accentTitle(t('คลังการ์ดสะสม', 'Card Codex'))}</h1>
        <p className="muted">{t('สำรวจการ์ดจากจักรวาล Prism และทดลองสะสมให้ครบทุกระดับความหายาก', 'Browse the Prism card catalog. Card ownership and pack opening are not available on the website.')}</p>
      </header>

      <div className={styles.switch} role="group" aria-label="Choose pack type">
        <button type="button" aria-pressed={pack === "holo"} onClick={() => setPack("holo")}><Layers3 size={16} aria-hidden="true" /> Holo</button>
        <button type="button" aria-pressed={pack === "prism"} onClick={() => setPack("prism")}><Sparkles size={16} aria-hidden="true" /> Prism</button>
      </div>
      <p className="muted text-sm">Catalog drop rates are design reference values, not live server odds.</p>
      <section id="pack-odds" className={`panel ${styles.odds}`} aria-labelledby="odds-heading">
        <div className={styles.sectionHead}>
          <h2 id="odds-heading">{t('อัตราการออก', 'Drop rates')}</h2>
          <p className="muted">{t(`แพ็ก ${packs[pack]} · รวม 100%`, `${packs[pack]} Pack · 100% total`)}</p>
        </div>
        <dl className={styles.oddsGrid}>
          {packOdds(pack).map(({ rarity: grade, chance }) => (
            <div key={grade} style={{ "--rarity": rarityDetails[grade].color } as CSSProperties}>
              <dt><span />{cardRarityLabel(grade, locale)}</dt>
              <dd>{displayOdds(chance)}</dd>
            </div>
          ))}
        </dl>
      </section>

      <section className={styles.catalog} aria-labelledby="catalog-heading">
        <div className={styles.sectionHead}>
          <h2 id="catalog-heading">{t('รายการการ์ด', 'Card catalog')}</h2>
          <p className="muted" role="status">{t(`${filtered.length} จาก ${cardPool.length} ใบ`, `${filtered.length} of ${cardPool.length} cards`)}</p>
        </div>
        <div className={styles.filters}>
          <label className={styles.search}>
            <span>{t('ค้นหาการ์ด', 'Search cards')}</span>
            <span className={styles.inputWrap}>
              <Search size={17} aria-hidden="true" />
              <input ref={searchRef} className="field" type="search" placeholder={t('ชื่อการ์ดหรือรหัส', 'Card name or ID')} value={query} onChange={(event) => setQuery(event.target.value)} />
            </span>
          </label>
          <label>
            <span>{t('ระดับความหายาก', 'Rarity')}</span>
            <select className="field" value={rarity} onChange={(event) => setRarity(event.target.value as Rarity | "all")}>
              <option value="all">{t('ทุกระดับ', 'All rarities')}</option>
              {rarities.map((grade) => <option key={grade} value={grade}>{cardRarityLabel(grade, locale)}</option>)}
            </select>
          </label>
          <label>
            <span>{t('หมวดหมู่', 'Category')}</span>
            <select className="field" value={category} onChange={(event) => setCategory(event.target.value as Category | "all")}>
              <option value="all">{t('ทุกหมวดหมู่', 'All categories')}</option>
              {(Object.keys(categories) as Category[]).map(key => <option key={key} value={key}>{cardCategoryLabel(key, locale)}</option>)}
            </select>
          </label>
        </div>

        {filtered.length === 0 ? (
          <div className={`panel ${styles.empty}`}>
            <Search size={22} aria-hidden="true" />
            <p>{t('ไม่พบการ์ดที่ตรงกับตัวกรอง', 'No cards match these filters')}</p>
            <button className="button" type="button" onClick={() => { setQuery(""); setRarity("all"); setCategory("all"); searchRef.current?.focus(); }}>{t('ล้างตัวกรอง', 'Clear filters')}</button>
          </div>
        ) : (
          <ul className={styles.cardGrid}>
            {filtered.map((card) => {
              const detail = rarityDetails[card.rarity];

              return (
                <li key={card.id} className={styles.card} style={{ "--rarity": detail.color } as CSSProperties}>
                  <div className={styles.cardArtwork}>
                    <CardArt card={card} />
                    <span>{card.id}</span>
                  </div>
                  <div className={styles.cardDetails}>
                    <div className={styles.cardMeta}><span>{cardRarityLabel(card.rarity, locale)}</span><span>{cardCategoryLabel(card.category, locale)}</span></div>
                    <h3>{card.name}</h3>
                    {locale === "th" && <p>{card.thai}</p>}
                    <p className={styles.description}>{cardDescription(card, locale)}</p>
                    <div className={styles.cardFoot}>
                      <span>{t('อัตราออก', 'Drop rate')} {displayOdds(cardOdds(card, pack))}</span>

                    </div>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </section>
    </main>
  );
}

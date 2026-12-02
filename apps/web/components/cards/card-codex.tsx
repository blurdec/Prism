"use client";

import { ArrowDown, Gem, Layers3, PackageOpen, Search, Sparkles } from "lucide-react";
import { useLocale } from "@/components/i18n/locale-provider";
import { localize, type Locale } from "@/lib/i18n";
import { type CSSProperties, useEffect, useId, useRef, useState } from "react";
import { CardArt } from "./card-art";
import {
  applyDraw, cardOdds, cardPool, categories, drawCard, emptyCollection, packOdds, rarities, rarityDetails,
  cardCategoryLabel, cardDescription, cardRarityLabel,
  type CatalogCard, type Category, type Collection, type Pack, type Rarity,
} from "./catalog";
import styles from "./card-codex.module.css";

const storageKey = "prism-card-codex-v1";
const legacyStorageKey = "neon-card-codex-v1";
const packs = { holo: "Holo", prism: "Prism" } as const;
const percent = {
  th: new Intl.NumberFormat("th-TH", { style: "percent", maximumFractionDigits: 2 }),
  en: new Intl.NumberFormat("en", { style: "percent", maximumFractionDigits: 2 }),
};

function loadCollection(): Collection {
  const stored = localStorage.getItem(storageKey) ?? localStorage.getItem(legacyStorageKey);
  if (!stored) return emptyCollection;
  const data: Partial<Collection> | null = JSON.parse(stored);
  if (!data || !Array.isArray(data.owned) || typeof data.opened !== "number" || typeof data.dust !== "number" || !Number.isFinite(data.opened) || !Number.isFinite(data.dust)) {
    return emptyCollection;
  }
  return {
    owned: cardPool.filter((card) => data.owned?.includes(card.id)).map((card) => card.id),
    dust: Math.max(0, Math.trunc(data.dust)),
    opened: Math.max(0, Math.trunc(data.opened)),
  };
}

type Reveal = { card: CatalogCard; dust: number; pack: Pack };
type CodexState = { collection: Collection; reveal: Reveal | null };

const initialState: CodexState = { collection: emptyCollection, reveal: null };

function PackArtwork({ pack, reveal, locale }: { pack: Pack; reveal: Reveal | null; locale: Locale }) {
  const emblemId = useId();
  return (
    <div aria-hidden="true" className={styles.packVisual} data-pack={pack}>
      <div className={styles.packOrbit} />
      <div className={styles.packGhost} />
      <div className={styles.packGhost} />
      {reveal ? (
        <div className={styles.revealedCard} data-pack={reveal.pack} style={{ "--relic": reveal.card.colors[0] } as CSSProperties}>
          <span>{reveal.card.id}</span>
          <CardArt card={reveal.card} />
          <strong>{reveal.card.name}</strong>
          <small>{cardRarityLabel(reveal.card.rarity, locale)}</small>
        </div>
      ) : (
        <div className={styles.packFoil}>
          <span>Prism</span>
          <svg viewBox="0 0 144 144" focusable="false">
            <defs>
              <linearGradient id={emblemId} x1="0" x2="1" y2="1">
                <stop stopColor="#f6f0ff" />
                <stop offset="1" stopColor="currentColor" />
              </linearGradient>
            </defs>
            <circle cx="72" cy="72" r="49" fill="none" stroke="currentColor" strokeOpacity=".45" strokeDasharray="3 5" />
            <circle cx="72" cy="72" r="58" fill="none" stroke="currentColor" strokeOpacity=".3" />
            <path d="M72 8 136 72 72 136 8 72Z" fill="none" stroke="currentColor" strokeOpacity=".75" />
            <path d="M72 17 112 72 72 127 32 72Z" fill="currentColor" fillOpacity=".13" stroke={`url(#${emblemId})`} strokeWidth="1.7" />
            <path d="m76 39-25 38h19l-3 28 26-39H74Z" fill={`url(#${emblemId})`} />
            <path d="M70 8h4m-4 128h4M8 70v4m128-4v4" stroke="white" strokeWidth="2" />
          </svg>
          <strong>{localize(locale, `แพ็ก ${packs[pack]}`, `${packs[pack]} Pack`)}</strong>
        </div>
      )}
    </div>
  );
}

export function CardCodex() {
  const locale = useLocale();
  const t = (th: string, en: string) => localize(locale, th, en);
  const searchRef = useRef<HTMLInputElement>(null);
  const displayOdds = (chance: number) => percent[locale].format(chance / 100);
  const [pack, setPack] = useState<Pack>("holo");
  const [query, setQuery] = useState("");
  const [rarity, setRarity] = useState<Rarity | "all">("all");
  const [category, setCategory] = useState<Category | "all">("all");
  const [ready, setReady] = useState(false);
  const [{ collection, reveal }, setCodex] = useState(initialState);

  useEffect(() => {
    try {
      setCodex({ collection: loadCollection(), reveal: null });
    } catch {
      // Continue in memory when browser storage is unavailable.
    }
    setReady(true);
  }, []);

  useEffect(() => {
    if (!ready) return;
    try {
      localStorage.setItem(storageKey, JSON.stringify(collection));
    localStorage.removeItem(legacyStorageKey);
    } catch {
      // The simulation remains usable for the current session.
    }
  }, [collection, ready]);

  const search = query.trim().normalize("NFC").toLowerCase();
  const filtered = cardPool.filter((card) =>
    (rarity === "all" || card.rarity === rarity) &&
    (category === "all" || card.category === category) &&
    [card.id, card.name, card.thai, card.description, card.descriptionEn].join(" ").normalize("NFC").toLowerCase().includes(search)
  );

  function openPack() {
    const card = drawCard(pack);
    setCodex((current) => {
      const next = applyDraw(current.collection, card);
      return { collection: next, reveal: { card, pack, dust: next.dust - current.collection.dust } };
    });
  }

  function changePack(next: Pack) {
    if (next === pack) return;
    setPack(next);
    setCodex((current) => ({ ...current, reveal: null }));
  }

  return (
    <main className={`page-shell ${styles.codex}`}>
      <header className={styles.pageHeader}>
        <div className="eyebrow"><Layers3 size={15} aria-hidden="true" /> Prism</div>
        <h1>{t('คลังการ์ดสะสม', 'Card Codex')}</h1>
        <p className="muted">{t('สำรวจการ์ดจากจักรวาล Prism และทดลองสะสมให้ครบทุกระดับความหายาก', 'Explore the Prism collection and try collecting cards of every rarity.')}</p>
      </header>

      <section className={styles.hero} data-pack={pack} aria-labelledby="card-pack-heading">
        <div className={styles.heroInfo}>
          <h2 id="card-pack-heading">{t('ห้องเปิดแพ็ก', 'Pack opening')}</h2>
          <p>{t('เลือกแพ็กเพื่อสุ่มการ์ด 1 ใบ การ์ดซ้ำจะกลายเป็นฝุ่นการ์ดตามระดับความหายาก', 'Choose a pack to draw one card. Duplicates turn into card dust based on their rarity.')}</p>
          <div className={styles.switch} role="group" aria-label={t('เลือกประเภทแพ็ก', 'Choose pack type')}>
            <button type="button" aria-pressed={pack === "holo"} onClick={() => changePack("holo")}><Layers3 size={16} aria-hidden="true" /> Holo</button>
            <button type="button" aria-pressed={pack === "prism"} onClick={() => changePack("prism")}><Sparkles size={16} aria-hidden="true" /> Prism</button>
          </div>
          <div className={styles.heroActions}>
            <button disabled={!ready} type="button" className="button button-primary" onClick={openPack}>
              <PackageOpen size={18} aria-hidden="true" /> {ready ? t('ทดลองเปิดแพ็ก', 'Open demo pack') : t('กำลังโหลดคลัง', 'Loading collection')}
            </button>
            <a className={styles.oddsLink} href="#pack-odds">{t('ดูอัตราการออก', 'View drop rates')} <ArrowDown size={15} aria-hidden="true" /></a>
          </div>
          <div className={styles.revealStatus} role="status">
            {reveal ? (
              <span key={collection.opened}>
                {t('ได้รับ', 'You drew')} <strong>{reveal.card.name}</strong>
                {reveal.dust > 0 ? <> {t('การ์ดซ้ำ', 'Duplicate')} · <strong>+{reveal.dust} {t('ฝุ่น', 'dust')}</strong></> : t(' · เพิ่มเข้าคลังแล้ว', ' · Added to your collection')}
              </span>
            ) : t('โหมดทดลอง · คลังและฝุ่นการ์ดบันทึกในเบราว์เซอร์นี้', 'Demo · Your collection and card dust are stored in this browser.')}
          </div>
        </div>
        <PackArtwork key={collection.opened} pack={pack} reveal={reveal} locale={locale} />
      </section>

      <div className={styles.progress} role="group" aria-label={t('ความคืบหน้าคลังการ์ด', 'Collection progress')}>
        <div><Layers3 size={17} aria-hidden="true" /><span>{t('สะสมแล้ว', 'Collected')}</span><strong>{collection.owned.length} / {cardPool.length}</strong></div>
        <div><PackageOpen size={17} aria-hidden="true" /><span>{t('เปิดแพ็ก', 'Packs opened')}</span><strong>{collection.opened}</strong></div>
        <div><Gem size={17} aria-hidden="true" /><span>{t('ฝุ่นการ์ด', 'Card dust')}</span><strong>{collection.dust}</strong></div>
      </div>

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
              const owned = collection.owned.includes(card.id);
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
                      {owned && <span>{t('มีในคลัง', 'Collected')}</span>}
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

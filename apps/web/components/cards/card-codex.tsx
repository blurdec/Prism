"use client";

import { ArrowDown, Gem, Layers3, PackageOpen, Search, Sparkles } from "lucide-react";
import { type CSSProperties, useEffect, useState } from "react";
import { CardArt } from "./card-art";
import {
  applyDraw, cardOdds, cardPool, categories, drawCard, emptyCollection, packOdds, rarities, rarityDetails,
  type CatalogCard, type Category, type Collection, type Pack, type Rarity,
} from "./catalog";
import styles from "./card-codex.module.css";

const storageKey = "neon-card-codex-v1";
const packs = { holo: "Holo", neon: "Prism" } as const;
const percent = new Intl.NumberFormat("th-TH", { maximumFractionDigits: 2 });

function displayOdds(chance: number) {
  return `${percent.format(chance)}%`;
}

function loadCollection(): Collection {
  const stored = localStorage.getItem(storageKey);
  if (!stored) return emptyCollection;
  const data: Partial<Collection> | null = JSON.parse(stored);
  if (!data || !Array.isArray(data.owned) || typeof data.opened !== "number" || typeof data.dust !== "number") {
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

function PackArtwork({ pack, reveal }: { pack: Pack; reveal: Reveal | null }) {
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
          <small>{rarityDetails[reveal.card.rarity].label}</small>
        </div>
      ) : (
        <div className={styles.packFoil}>
          <span>Prism</span>
          <svg viewBox="0 0 144 144" focusable="false">
            <defs>
              <linearGradient id="neon-pack-emblem" x1="0" x2="1" y2="1">
                <stop stopColor="#f6f0ff" />
                <stop offset="1" stopColor="currentColor" />
              </linearGradient>
            </defs>
            <circle cx="72" cy="72" r="49" fill="none" stroke="currentColor" strokeOpacity=".45" strokeDasharray="3 5" />
            <circle cx="72" cy="72" r="58" fill="none" stroke="currentColor" strokeOpacity=".3" />
            <path d="M72 8 136 72 72 136 8 72Z" fill="none" stroke="currentColor" strokeOpacity=".75" />
            <path d="M72 17 112 72 72 127 32 72Z" fill="currentColor" fillOpacity=".13" stroke="url(#neon-pack-emblem)" strokeWidth="1.7" />
            <path d="m76 39-25 38h19l-3 28 26-39H74Z" fill="url(#neon-pack-emblem)" />
            <path d="M70 8h4m-4 128h4M8 70v4m128-4v4" stroke="white" strokeWidth="2" />
          </svg>
          <strong>{packs[pack]} Pack</strong>
        </div>
      )}
    </div>
  );
}

export function CardCodex() {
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
    } catch {
      // The simulation remains usable for the current session.
    }
  }, [collection, ready]);

  const search = query.trim().toLocaleLowerCase();
  const filtered = cardPool.filter((card) =>
    (rarity === "all" || card.rarity === rarity) &&
    (category === "all" || card.category === category) &&
    `${card.id} ${card.name} ${card.thai} ${card.description}`.toLocaleLowerCase().includes(search)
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
        <div className="eyebrow"><Layers3 size={15} aria-hidden="true" /> คลังการ์ด Prism</div>
        <h1>Card Codex</h1>
        <p className="muted">สำรวจการ์ดจากจักรวาล Prism และทดลองสะสมให้ครบทุกระดับความหายาก</p>
      </header>

      <section className={styles.hero} data-pack={pack} aria-labelledby="card-pack-heading">
        <div className={styles.heroInfo}>
          <h2 id="card-pack-heading">ห้องเปิดแพ็ก</h2>
          <p>เลือกแพ็กเพื่อสุ่มการ์ด 1 ใบ การ์ดซ้ำจะกลายเป็นฝุ่นการ์ดตามระดับความหายาก</p>
          <div className={styles.switch} role="group" aria-label="เลือกประเภทแพ็ก">
            <button type="button" aria-pressed={pack === "holo"} onClick={() => changePack("holo")}><Layers3 size={16} aria-hidden="true" /> Holo</button>
            <button type="button" aria-pressed={pack === "neon"} onClick={() => changePack("neon")}><Sparkles size={16} aria-hidden="true" /> Prism</button>
          </div>
          <div className={styles.heroActions}>
            <button disabled={!ready} type="button" className="button button-primary" onClick={openPack}>
              <PackageOpen size={18} aria-hidden="true" /> ทดลองเปิดแพ็ก
            </button>
            <a className={styles.oddsLink} href="#pack-odds">ดูอัตราการออก <ArrowDown size={15} aria-hidden="true" /></a>
          </div>
          <div className={styles.revealStatus} role="status">
            {reveal ? (
              <span key={collection.opened}>
                ได้รับ <strong>{reveal.card.name}</strong>
                {reveal.dust > 0 ? <> การ์ดซ้ำ · <strong>+{reveal.dust} ฝุ่น</strong></> : " · เพิ่มเข้าคลังแล้ว"}
              </span>
            ) : "โหมดทดลอง · คลังและฝุ่นการ์ดบันทึกในเบราว์เซอร์นี้"}
          </div>
        </div>
        <PackArtwork key={collection.opened} pack={pack} reveal={reveal} />
      </section>

      <div className={styles.progress} role="group" aria-label="ความคืบหน้าคลังการ์ด">
        <div><Layers3 size={17} aria-hidden="true" /><span>สะสมแล้ว</span><strong>{collection.owned.length} / {cardPool.length}</strong></div>
        <div><PackageOpen size={17} aria-hidden="true" /><span>เปิดแพ็ก</span><strong>{collection.opened}</strong></div>
        <div><Gem size={17} aria-hidden="true" /><span>ฝุ่นการ์ด</span><strong>{collection.dust}</strong></div>
      </div>

      <section id="pack-odds" className={`panel ${styles.odds}`} aria-labelledby="odds-heading">
        <div className={styles.sectionHead}>
          <h2 id="odds-heading">อัตราการออก</h2>
          <p className="muted">{packs[pack]} Pack · รวม 100%</p>
        </div>
        <dl className={styles.oddsGrid}>
          {packOdds(pack).map(({ rarity: grade, chance }) => (
            <div key={grade} style={{ "--rarity": rarityDetails[grade].color } as CSSProperties}>
              <dt><span />{rarityDetails[grade].label}</dt>
              <dd>{displayOdds(chance)}</dd>
            </div>
          ))}
        </dl>
      </section>

      <section className={styles.catalog} aria-labelledby="catalog-heading">
        <div className={styles.sectionHead}>
          <h2 id="catalog-heading">รายการการ์ด</h2>
          <p className="muted" role="status">{filtered.length} จาก {cardPool.length} ใบ</p>
        </div>
        <div className={styles.filters}>
          <label className={styles.search}>
            <span>ค้นหาการ์ด</span>
            <span className={styles.inputWrap}>
              <Search size={17} aria-hidden="true" />
              <input className="field" type="search" placeholder="ชื่อการ์ดหรือรหัส" value={query} onChange={(event) => setQuery(event.target.value)} />
            </span>
          </label>
          <label>
            <span>ระดับความหายาก</span>
            <select className="field" value={rarity} onChange={(event) => setRarity(event.target.value as Rarity | "all")}>
              <option value="all">ทุกระดับ</option>
              {rarities.map((grade) => <option key={grade} value={grade}>{rarityDetails[grade].label}</option>)}
            </select>
          </label>
          <label>
            <span>หมวดหมู่</span>
            <select className="field" value={category} onChange={(event) => setCategory(event.target.value as Category | "all")}>
              <option value="all">ทุกหมวดหมู่</option>
              {Object.entries(categories).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
            </select>
          </label>
        </div>

        {filtered.length === 0 ? (
          <div className={`panel ${styles.empty}`}>
            <Search size={22} aria-hidden="true" />
            <p>ไม่พบการ์ดที่ตรงกับตัวกรอง</p>
            <button className="button" type="button" onClick={() => { setQuery(""); setRarity("all"); setCategory("all"); }}>ล้างตัวกรอง</button>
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
                    <div className={styles.cardMeta}><span>{detail.label}</span><span>{categories[card.category]}</span></div>
                    <h3>{card.name}</h3>
                    <p>{card.thai}</p>
                    <p className={styles.description}>{card.description}</p>
                    <div className={styles.cardFoot}>
                      <span>อัตราออก {displayOdds(cardOdds(card, pack))}</span>
                      {owned && <span>มีในคลัง</span>}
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

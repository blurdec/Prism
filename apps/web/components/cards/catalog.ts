import type { Locale } from '@/lib/i18n';

export const rarityDetails = {
  common: { label: "Common", th: "ทั่วไป", color: "#9baad8", dust: 5 },
  rare: { label: "Rare", th: "หายาก", color: "#60dae9", dust: 15 },
  epic: { label: "Epic", th: "มหากาพย์", color: "#bc96ff", dust: 40 },
  legendary: { label: "Legendary", th: "ตำนาน", color: "#ffc88a", dust: 100 },
  prism_mythic: { label: "Prism Mythic", th: "Prism Mythic", color: "#ff91d8", dust: 250 },
} as const;

export const categories = {
  entity: "สิ่งมีชีวิต",
  artifact: "วัตถุโบราณ",
  signal: "สัญญาณ",
} as const;

export type Rarity = keyof typeof rarityDetails;
export type Category = keyof typeof categories;
export type Pack = "holo" | "prism";

export type CatalogCard = {
  id: string;
  name: string;
  thai: string;
  rarity: Rarity;
  category: Category;
  description: string;
  descriptionEn: string;
  colors: readonly [string, string, string];
  art: "shard" | "relay" | "moth" | "key" | "eye" | "tide" | "crown" | "heart";
  weights: Record<Pack, number>;
};

export const cardPool = [
  { id: "N-001", name: "Static Shard", thai: "เสี้ยวคลื่นนิ่ง", rarity: "common", category: "artifact", description: "เศษผลึกที่เก็บเสียงซ่าจากสถานีวิทยุร้าง", descriptionEn: "A crystal fragment that carries static from an abandoned radio station.", colors: ["#b9ceff", "#5574db", "#141a43"], art: "shard", weights: { holo: 270, prism: 185 } },
  { id: "N-002", name: "Echo Relay", thai: "สถานีเสียงสะท้อน", rarity: "common", category: "signal", description: "ส่งสัญญาณซ้ำทุกคืนจากหอคอยปลายเขตเมือง", descriptionEn: "This relay broadcasts the same signal every night from a tower at the edge of the city.", colors: ["#98a9ff", "#6a67d5", "#181736"], art: "relay", weights: { holo: 270, prism: 185 } },
  { id: "N-003", name: "Prism Moth", thai: "ผีเสื้อปริซึม", rarity: "rare", category: "entity", description: "ปีกจะเปลี่ยนสีเมื่อบินผ่านแสงจากป้ายเมือง", descriptionEn: "Its wings change color as it flies past the city lights.", colors: ["#7cf8f3", "#1c9ea6", "#122d43"], art: "moth", weights: { holo: 140, prism: 123 } },
  { id: "N-004", name: "Moon Key", thai: "กุญแจจันทร์เสี้ยว", rarity: "rare", category: "artifact", description: "เปิดประตูที่ปรากฏขึ้นเฉพาะในคืนเดือนดับ", descriptionEn: "It opens a door that appears only on moonless nights.", colors: ["#9de7ff", "#237bde", "#121d43"], art: "key", weights: { holo: 140, prism: 123 } },
  { id: "N-005", name: "Oracle Lens", thai: "เลนส์พยากรณ์", rarity: "epic", category: "artifact", description: "เผยภาพเมืองในอีกหนึ่งนาทีผ่านแสงที่หักเห", descriptionEn: "Refracted light reveals the city as it will look a minute from now.", colors: ["#e1a6ff", "#984ee5", "#2c154b"], art: "eye", weights: { holo: 70, prism: 109 } },
  { id: "N-006", name: "Violet Tide", thai: "กระแสม่วง", rarity: "epic", category: "signal", description: "คลื่นพลังงานที่ไหลย้อนขึ้นตึกก่อนรุ่งสาง", descriptionEn: "A wave of energy that flows up the buildings before dawn.", colors: ["#ff9be4", "#b943bd", "#341446"], art: "tide", weights: { holo: 70, prism: 109 } },
  { id: "N-007", name: "Solar Diadem", thai: "มงกุฎสุริยะ", rarity: "legendary", category: "artifact", description: "มงกุฎที่ยังคงแผ่ความร้อนจากดวงอาทิตย์ดวงเก่า", descriptionEn: "A crown that still radiates heat from an ancient sun.", colors: ["#ffd0a0", "#dd823d", "#3e222a"], art: "crown", weights: { holo: 35, prism: 120 } },
  { id: "N-008", name: "Prism Heart", thai: "หัวใจปริซึม", rarity: "prism_mythic", category: "entity", description: "หัวใจของเมืองที่เต้นหนึ่งครั้งต่อการดับของดาว", descriptionEn: "The heart of the city beats once each time a star goes dark.", colors: ["#ffb1ec", "#e647bd", "#36134d"], art: "heart", weights: { holo: 5, prism: 46 } },
] as const satisfies readonly CatalogCard[];

const categoriesEn = { entity: "Creature", artifact: "Artifact", signal: "Signal" } satisfies Record<Category, string>;

export function cardCategoryLabel(category: Category, locale: Locale) {
  return locale === "en" ? categoriesEn[category] : categories[category];
}

export function cardDescription(card: CatalogCard, locale: Locale) {
  return locale === "en" ? card.descriptionEn : card.description;
}

export function cardRarityLabel(rarity: Rarity, locale: Locale) {
  return locale === "en" ? rarityDetails[rarity].label : rarityDetails[rarity].th;
}

export const rarities = Object.keys(rarityDetails) as Rarity[];

const packWeight = (pack: Pack) => cardPool.reduce((sum, card) => sum + card.weights[pack], 0);

export function packOdds(pack: Pack) {
  const total = packWeight(pack);
  return rarities.map((rarity) => ({
    rarity,
    chance: 100 * cardPool
      .filter((card) => card.rarity === rarity)
      .reduce((sum, card) => sum + card.weights[pack], 0) / total,
  }));
}

export function cardOdds(card: CatalogCard, pack: Pack) {
  return 100 * card.weights[pack] / packWeight(pack);
}

export function drawCard(pack: Pack, random = Math.random()): CatalogCard {
  let remaining = random * packWeight(pack);
  for (const card of cardPool) {
    remaining -= card.weights[pack];
    if (remaining < 0) return card;
  }
  return cardPool[0];
}

export type Collection = { owned: string[]; dust: number; opened: number };
export const emptyCollection: Collection = { owned: [], dust: 0, opened: 0 };

export function applyDraw(collection: Collection, card: CatalogCard): Collection {
  const duplicate = collection.owned.includes(card.id);
  return {
    owned: duplicate ? collection.owned : [...collection.owned, card.id],
    dust: collection.dust + (duplicate ? rarityDetails[card.rarity].dust : 0),
    opened: collection.opened + 1,
  };
}

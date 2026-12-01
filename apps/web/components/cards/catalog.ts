export const rarityDetails = {
  common: { label: "Common", color: "#9baad8", dust: 5 },
  rare: { label: "Rare", color: "#60dae9", dust: 15 },
  epic: { label: "Epic", color: "#bc96ff", dust: 40 },
  legendary: { label: "Legendary", color: "#ffc88a", dust: 100 },
  neon_mythic: { label: "Prism Mythic", color: "#ff91d8", dust: 250 },
} as const;

export const categories = {
  entity: "สิ่งมีชีวิต",
  artifact: "วัตถุโบราณ",
  signal: "สัญญาณ",
} as const;

export type Rarity = keyof typeof rarityDetails;
export type Category = keyof typeof categories;
export type Pack = "holo" | "neon";

export type CatalogCard = {
  id: string;
  name: string;
  thai: string;
  rarity: Rarity;
  category: Category;
  description: string;
  colors: readonly [string, string, string];
  art: "shard" | "relay" | "moth" | "key" | "eye" | "tide" | "crown" | "heart";
  weights: Record<Pack, number>;
};

export const cardPool = [
  { id: "N-001", name: "Static Shard", thai: "เสี้ยวคลื่นนิ่ง", rarity: "common", category: "artifact", description: "เศษผลึกที่เก็บเสียงซ่าจากสถานีวิทยุร้าง", colors: ["#b9ceff", "#5574db", "#141a43"], art: "shard", weights: { holo: 270, neon: 185 } },
  { id: "N-002", name: "Echo Relay", thai: "สถานีเสียงสะท้อน", rarity: "common", category: "signal", description: "ส่งสัญญาณซ้ำทุกคืนจากหอคอยปลายเขตเมือง", colors: ["#98a9ff", "#6a67d5", "#181736"], art: "relay", weights: { holo: 270, neon: 185 } },
  { id: "N-003", name: "Prism Moth", thai: "ผีเสื้อปริซึม", rarity: "rare", category: "entity", description: "ปีกจะเปลี่ยนสีเมื่อบินผ่านแสงจากป้ายเมือง", colors: ["#7cf8f3", "#1c9ea6", "#122d43"], art: "moth", weights: { holo: 140, neon: 123 } },
  { id: "N-004", name: "Moon Key", thai: "กุญแจจันทร์เสี้ยว", rarity: "rare", category: "artifact", description: "เปิดประตูที่ปรากฏขึ้นเฉพาะในคืนเดือนดับ", colors: ["#9de7ff", "#237bde", "#121d43"], art: "key", weights: { holo: 140, neon: 123 } },
  { id: "N-005", name: "Oracle Lens", thai: "เลนส์พยากรณ์", rarity: "epic", category: "artifact", description: "เผยภาพเมืองในอีกหนึ่งนาทีผ่านแสงที่หักเห", colors: ["#e1a6ff", "#984ee5", "#2c154b"], art: "eye", weights: { holo: 70, neon: 109 } },
  { id: "N-006", name: "Violet Tide", thai: "กระแสม่วง", rarity: "epic", category: "signal", description: "คลื่นพลังงานที่ไหลย้อนขึ้นตึกก่อนรุ่งสาง", colors: ["#ff9be4", "#b943bd", "#341446"], art: "tide", weights: { holo: 70, neon: 109 } },
  { id: "N-007", name: "Solar Diadem", thai: "มงกุฎสุริยะ", rarity: "legendary", category: "artifact", description: "มงกุฎที่ยังคงแผ่ความร้อนจากดวงอาทิตย์ดวงเก่า", colors: ["#ffd0a0", "#dd823d", "#3e222a"], art: "crown", weights: { holo: 35, neon: 120 } },
  { id: "N-008", name: "Prism Heart", thai: "หัวใจปริซึม", rarity: "neon_mythic", category: "entity", description: "หัวใจของเมืองที่เต้นหนึ่งครั้งต่อการดับของดาว", colors: ["#ffb1ec", "#e647bd", "#36134d"], art: "heart", weights: { holo: 5, neon: 46 } },
] as const satisfies readonly CatalogCard[];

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

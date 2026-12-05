import type { PublicServer } from "./selection";

export type CreditStanding = { name?: string; credits: string };
export type LevelStanding = { name?: string; level: number; xp: string };
export type VoiceStanding = { name?: string; minutes: string };
export type CardDiscovery = { name: string; rarity: "legendary" | "prism_mythic"; count: string };

export type Standings = {
  credits: CreditStanding[];
  levels: LevelStanding[];
  voice: VoiceStanding[];
  cards: CardDiscovery[];
};

export type Leaderboard =
  | { state: "preview" | "public"; servers: PublicServer[]; server: PublicServer; standings: Standings }
  | { state: "invalid"; servers: PublicServer[]; preview: boolean }
  | { state: "closed" | "unavailable" };

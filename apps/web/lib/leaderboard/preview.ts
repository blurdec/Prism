import { resolveServer, type PublicServer } from "./selection";
import type { Leaderboard, Standings } from "./types";

const previewServers: Array<PublicServer & Standings> = [
  {
    key: "preview-aurora", name: "Aurora Station",
    credits: [
      { name: "Ion Weaver", credits: "184200" },
      { name: "Lunar Noise", credits: "136950" },
      { name: "Quartz Fox", credits: "118600" },
      { name: "Nova Relay", credits: "94600" },
      { name: "Mint Signal", credits: "78320" },
    ],
    levels: [
      { name: "Lunar Noise", level: 48, xp: "45260" },
      { name: "Ion Weaver", level: 45, xp: "40810" },
      { name: "Nova Relay", level: 42, xp: "36900" },
      { name: "Quartz Fox", level: 39, xp: "32870" },
      { name: "Mint Signal", level: 34, xp: "28950" },
    ],
    voice: [
      { name: "Nova Relay", minutes: "9400" },
      { name: "Quartz Fox", minutes: "7860" },
      { name: "Lunar Noise", minutes: "6430" },
      { name: "Ion Weaver", minutes: "5280" },
      { name: "Mint Signal", minutes: "3910" },
    ],
    cards: [
      { name: "Prism Heart", rarity: "prism_mythic", count: "2" },
      { name: "Solar Diadem", rarity: "legendary", count: "9" },
    ],
  },
  {
    key: "preview-midnight", name: "Midnight Relay",
    credits: [
      { name: "Echo Bloom", credits: "144300" },
      { name: "Silica Ray", credits: "107240" },
      { name: "Pixel Moon", credits: "87150" },
    ],
    levels: [
      { name: "Silica Ray", level: 40, xp: "34700" },
      { name: "Echo Bloom", level: 35, xp: "29110" },
      { name: "Pixel Moon", level: 29, xp: "24520" },
    ],
    voice: [
      { name: "Pixel Moon", minutes: "8300" },
      { name: "Echo Bloom", minutes: "6950" },
      { name: "Silica Ray", minutes: "5280" },
    ],
    cards: [
      { name: "Prism Heart", rarity: "prism_mythic", count: "1" },
      { name: "Solar Diadem", rarity: "legendary", count: "5" },
    ],
  },
];

export function previewLeaderboard(requested: unknown): Leaderboard {
  const servers = previewServers.map(({ key, name }) => ({ key, name }));
  const selected = resolveServer(previewServers, requested);
  if (!selected) return { state: "invalid", servers, preview: true };
  const { key, name, ...standings } = selected;
  return { state: "preview", servers, server: { key, name }, standings };
}

import { useId } from "react";
import type { CatalogCard } from "./catalog";

const constellation = [
  [17, 25, 1], [47, 15, 0.8], [67, 43, 1], [79, 12, 0.8], [107, 27, 1.25],
  [145, 14, 1], [165, 42, 0.65], [187, 19, 1.3], [204, 34, 1], [223, 13, 0.8],
  [38, 83, 1.3], [28, 113, 1], [44, 141, 0.8], [196, 102, 1.1], [185, 143, 0.8],
  [220, 115, 1], [17, 153, 0.7], [77, 154, 1.1], [161, 154, 0.85], [212, 150, 1.5],
] as const;

function Relic({ art }: { art: CatalogCard["art"] }) {
  switch (art) {
    case "shard": return <>
      <path d="m120 19 34 49-13 55-28 14-25-34 6-48Z" />
      <path d="m120 19 11 53-18 65m41-69-23 4-37-17m-6 48 43-31 10 51" fill="none" />
      <path d="m74 68 7 17-12 17-6-15Zm88 19 20 6-13 15-12-4Zm-8-51 12 12-9 11-5-8Z" />
    </>;
    case "relay": return <>
      <path d="m120 25 11 30-11 25-11-25Zm-7 50h14l16 51H97Zm-13 53h40l9 8H91Z" />
      <path d="M111 92h18m-22 13h26m-30 13h34m-54-66q0 24 18 34m56-34q0 24-18 34m-64-49q-11 33 11 57m79-57q11 33-11 57M120 13v9" fill="none" />
    </>;
    case "moth": return <>
      <path d="M120 69C106 44 83 28 52 32L66 66l33 30c-19-7-30 0-35 16 17 13 47 9 56-17 9 26 39 30 56 17-5-16-16-23-35-16l33-30 14-34c-31-4-54 12-68 37Z" />
      <path d="m52 32 54 51-40-17m122-34-54 51 40-17m-73 31-23 14m61-14 23 14m-42-42-10-12m10 12 10-12m-10 12v43" fill="none" />
    </>;
    case "key": return <>
      <path d="M139 27a28 28 0 1 0 28 38 24 24 0 0 1-28-38Zm-16 54-34 38 8 8 8-8 7 7 11-12-7-7 20-20Z" />
      <path d="M134 36a21 21 0 0 0-2 37m-4 16-34 34m69-85v14m-7-7h14m-71 4v13m-7-6h14" fill="none" />
    </>;
    case "eye": return <>
      <path d="M57 80q24-35 63-35 39 0 63 35-24 35-63 35-39 0-63-35Z" />
      <circle cx="120" cy="80" r="26" />
      <path d="m120 58 11 22-11 22-11-22Z" />
      <path d="m120 28 5 8-5 5-5-5Zm0 91 5 5-5 8-5-8ZM72 66l-12-9m108 9 12-9m-108 37-12 9m108-9 12 9" fill="none" />
    </>;
    case "tide": return <>
      <path d="M57 105c21 0 27-34 41-44 21-15 41 5 53 0 7-3 12-14 12-25 19 16 17 42 1 56-19 17-43-5-58 16-11 16-36 18-49-3Z" />
      <path d="M62 106c24 13 33-31 55-31 12 0 23 14 43 4m-65 42c31-26 57 1 80-30m-82-42c15-13 31-5 45 1" fill="none" />
      <circle cx="174" cy="29" r="4" />
      <circle cx="149" cy="47" r="3" />
    </>;
    case "crown": return <>
      <path d="m73 67 21 15 26-40 25 40 22-15-10 44H83Zm11 49h72l-4 12H88Z" />
      <path d="m120 42 1 60m-27-20 27 20 24-20m-61 34 37-14 36 14m-76-8h78" fill="none" />
      <path d="m120 17 5 9-5 9-5-9ZM66 51l4 6-4 6-4-6Zm108 0 4 6-4 6-4-6Z" />
    </>;
    case "heart": return <>
      <path d="M120 49c10-19 38-22 52-4 22 30-18 58-52 82-34-24-74-52-52-82 14-18 42-15 52 4Z" />
      <path d="m120 49 6 23 31 2-20 18-17 35m0-78-6 23-31 2 20 18 17 35M68 45l15 29-10 9m99-38-15 29 10 9m-53-11 6 16 6-16m-23 20 17-4 17 4" fill="none" />
      <path d="M120 20v13m-36 76-9 9m81-9 9 9" fill="none" />
    </>;
  }
}

export function CardArt({ card, className }: { card: CatalogCard; className?: string }) {
  const id = useId();
  const [light, accent, shadow] = card.colors;
  return (
    <svg aria-hidden="true" focusable="false" className={className} viewBox="0 0 240 168" preserveAspectRatio="xMidYMid slice">
      <defs>
        <radialGradient id={`${id}-space`} cx="50%" cy="46%" r="67%">
          <stop stopColor={shadow} />
          <stop offset="1" stopColor="#0b0a1e" />
        </radialGradient>
        <linearGradient id={`${id}-relic`} x1="0" x2="1" y2="1">
          <stop stopColor={light} stopOpacity=".8" />
          <stop offset=".52" stopColor={accent} stopOpacity=".45" />
          <stop offset="1" stopColor={shadow} />
        </linearGradient>
        <pattern id={`${id}-grid`} width="15" height="15" patternUnits="userSpaceOnUse">
          <path d="M0 15V0h15" fill="none" stroke={accent} strokeOpacity=".15" strokeWidth=".7" />
        </pattern>
        <filter id={`${id}-glow`} x="-45%" y="-45%" width="190%" height="190%">
          <feGaussianBlur stdDeviation="4" />
        </filter>
      </defs>
      <rect width="240" height="168" fill={`url(#${id}-space)`} />
      <rect width="240" height="168" fill={`url(#${id}-grid)`} />
      <g fill="none" stroke={accent}>
        <path d="M0 132h31l19 19h140l19-19h31M0 136h26l21 20h145l21-20h27M0 29h34l19-18h134l19 18h34" opacity=".4" />
        <circle cx="120" cy="79" r="65" strokeDasharray="2 4" opacity=".68" />
        <circle cx="120" cy="79" r="59" opacity=".35" />
        <ellipse cx="120" cy="80" rx="90" ry="32" transform="rotate(-24 120 80)" opacity=".35" />
        <path d="M120 8v152M43 79h154M64 23l112 112m0-112L64 135" opacity=".22" />
        <path d="M14 44V16h28m156 0h28v28M14 124v28h28m156 0h28v-28" opacity=".7" />
      </g>
      <g fill={light} opacity=".56">
        {constellation.map(([x, y, r]) => <circle key={`${x}-${y}`} cx={x} cy={y} r={r} />)}
      </g>
      <g fill="none" stroke={light} strokeWidth="3.2" opacity=".8" filter={`url(#${id}-glow)`}>
        <Relic art={card.art} />
      </g>
      <g fill={`url(#${id}-relic)`} stroke={light} strokeWidth="1.3" strokeLinejoin="round" strokeLinecap="round">
        <Relic art={card.art} />
      </g>
    </svg>
  );
}

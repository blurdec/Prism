export function PrismMark({ size = 24 }: { size?: number } = {}) {
  return (
    <svg width={size} height={size} viewBox="0 0 160 160" aria-hidden="true" focusable="false" fill="none">
      <defs>
        <linearGradient id="prism-gem-left" x1="37" y1="18" x2="82" y2="139" gradientUnits="userSpaceOnUse">
          <stop stopColor="#FFFFFF"/><stop offset=".34" stopColor="#DDFBFF"/><stop offset=".72" stopColor="#A7DDF2"/><stop offset="1" stopColor="#7185C9"/>
        </linearGradient>
        <linearGradient id="prism-gem-right" x1="79" y1="10" x2="130" y2="135" gradientUnits="userSpaceOnUse">
          <stop stopColor="#FFFFFF"/><stop offset=".32" stopColor="#E8DEFF"/><stop offset=".68" stopColor="#B7A5F4"/><stop offset="1" stopColor="#7168BC"/>
        </linearGradient>
        <linearGradient id="prism-orbit-front" x1="16" y1="111" x2="147" y2="54" gradientUnits="userSpaceOnUse">
          <stop stopColor="#B8A2FF"/><stop offset=".48" stopColor="#FFFFFF"/><stop offset="1" stopColor="#9CECF5"/>
        </linearGradient>
        <linearGradient id="prism-orbit-back" x1="25" y1="36" x2="138" y2="119" gradientUnits="userSpaceOnUse">
          <stop stopColor="#8F8BE7"/><stop offset=".55" stopColor="#D8CFFF"/><stop offset="1" stopColor="#A5EAF0"/>
        </linearGradient>
        <radialGradient id="prism-gem-glow" cx="0" cy="0" r="1" gradientTransform="matrix(0 86 -70 0 80 75)" gradientUnits="userSpaceOnUse">
          <stop stopColor="#DCCFFF" stopOpacity=".42"/><stop offset="1" stopColor="#A7EAF4" stopOpacity="0"/>
        </radialGradient>
        <filter id="prism-soft-glow" x="0" y="0" width="160" height="160" filterUnits="userSpaceOnUse">
          <feGaussianBlur stdDeviation="5"/>
        </filter>
      </defs>
      <circle cx="80" cy="78" r="68" fill="url(#prism-gem-glow)"/>
      <path d="M80 10 126 61 80 145 34 61 80 10Z" fill="url(#prism-gem-left)"/>
      <path d="M80 10 126 61 80 145V10Z" fill="url(#prism-gem-right)"/>
      <path d="m34 61 46-12 46 12M80 10v39M34 61l46 84 46-84M80 49 58 76l22 69 22-69L80 49Z" stroke="#FFFFFF" strokeOpacity=".94" strokeWidth="2"/>
      <path d="M22 103C-1 71 48 32 94 35c43 3 62 29 39 58-23 29-85 49-113 21" stroke="url(#prism-orbit-back)" strokeOpacity=".78" strokeWidth="4.5" strokeLinecap="round"/>
      <path d="M18 93C4 72 45 48 83 47c39-1 67 14 56 37-13 27-76 49-108 35-13-6-18-15-13-26" stroke="url(#prism-orbit-front)" strokeWidth="5.5" strokeLinecap="round"/>
      <path d="M126 13v22M115 24h22M29 30v13M22.5 36.5h13M139 111v15M131.5 118.5h15" stroke="#FFFFFF" strokeWidth="2.5" strokeLinecap="round"/>
      <circle cx="126" cy="24" r="3" fill="#FFFFFF"/>
      <circle cx="29" cy="36" r="2.3" fill="#E9E5FF"/>
      <circle cx="139" cy="118" r="2" fill="#D9FAFF"/>
    </svg>
  )
}

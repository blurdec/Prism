import { ImageResponse } from 'next/og'

export const dynamic = 'force-static'

export function GET() {
  return new ImageResponse(
    <div style={{ display: 'flex', position: 'relative', alignItems: 'center', width: '100%', height: '100%', background: '#09090b', color: '#f4f4f5', padding: 72 }}>
      <svg viewBox="0 0 1200 630" width="1200" height="630" style={{ position: 'absolute', top: 0, left: 0 }}>
        <defs>
          <radialGradient id="glow">
            <stop offset="0" stopColor="#3730a3" stopOpacity=".78" />
            <stop offset="1" stopColor="#09090b" stopOpacity="0" />
          </radialGradient>
          <pattern id="grid" width="36" height="36" patternUnits="userSpaceOnUse">
            <path d="M0 36V0H36" fill="none" stroke="#6366f1" strokeOpacity=".23" />
          </pattern>
        </defs>
        <circle cx="900" cy="318" r="340" fill="url(#glow)" />
        <rect x="670" y="66" width="460" height="498" rx="25" fill="url(#grid)" stroke="#818cf8" strokeOpacity=".45" />
        <g fill="none" stroke="#818cf8" strokeOpacity=".55">
          <circle cx="900" cy="315" r="170" />
          <circle cx="900" cy="315" r="138" />
          <circle cx="900" cy="315" r="106" />
          <circle cx="900" cy="315" r="73" />
        </g>
        <path d="M686 315H776L788 291L803 346L822 266L847 365L868 306L885 315H907L923 282L945 356L970 260L990 345L1007 294L1024 315H1115" fill="none" stroke="#67e8f9" strokeWidth="4" strokeLinecap="round" strokeLinejoin="round" />
        <circle cx="1099" cy="97" r="6" fill="#67e8f9" />
        <path d="M72 542H616" fill="none" stroke="#818cf8" strokeOpacity=".38" />
      </svg>
      <div style={{ display: 'flex', flexDirection: 'column', marginBottom: 20 }}>
        <div style={{ display: 'flex', fontSize: 21, letterSpacing: 6, color: '#67e8f9' }}>COMMUNITY TOOLS</div>
        <div style={{ display: 'flex', fontSize: 141, fontWeight: 700, letterSpacing: -6, lineHeight: 1.12 }}>
          Prism<span style={{ color: '#a5b4fc' }}>.</span>
        </div>
        <div style={{ display: 'flex', marginTop: 18, fontSize: 26, color: '#bec4d6' }}>Music, cards, and community tools</div>
      </div>
    </div>,
    { width: 1200, height: 630 },
  )
}

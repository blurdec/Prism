import { useId } from 'react'

export function PrismMark({ size = 24 }: { size?: number } = {}) {
  const id = useId().replace(/:/g, '')
  const gradient = `prism-gradient-${id}`
  const orbit = `prism-orbit-${id}`
  const glow = `prism-glow-${id}`

  return (
    <svg
      className="prism-brand-mark"
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 128 128"
      width={size}
      height={size}
      role="img"
      aria-hidden="true"
      focusable="false"
      style={{ width: size, height: size, display: 'block', overflow: 'visible' }}
    >
      <defs>
        <linearGradient id={gradient} x1="26" y1="20" x2="100" y2="108" gradientUnits="userSpaceOnUse">
          <stop stopColor="#F7F5FF" />
          <stop offset=".38" stopColor="#C9C5FF" />
          <stop offset=".72" stopColor="#A78BFA" />
          <stop offset="1" stopColor="#8DE5EE" />
        </linearGradient>
        <linearGradient id={orbit} x1="12" y1="85" x2="116" y2="40" gradientUnits="userSpaceOnUse">
          <stop stopColor="#A78BFA" />
          <stop offset=".5" stopColor="#F5EFFF" />
          <stop offset="1" stopColor="#8DE5EE" />
        </linearGradient>
        <filter id={glow} x="-35%" y="-35%" width="170%" height="170%">
          <feGaussianBlur stdDeviation="2.8" result="blur" />
          <feMerge><feMergeNode in="blur" /><feMergeNode in="SourceGraphic" /></feMerge>
        </filter>
      </defs>
      <g filter={`url(#${glow})`}>
        <text x="64" y="94" textAnchor="middle" fontFamily="Arial, sans-serif" fontSize="91" fontWeight="800" fill={`url(#${gradient})`}>P</text>
        <ellipse cx="64" cy="65" rx="55" ry="22" transform="rotate(-23 64 65)" fill="none" stroke={`url(#${orbit})`} strokeWidth="4.2" />
        <path d="m101 22 2.5 6.5L110 31l-6.5 2.5L101 40l-2.5-6.5L92 31l6.5-2.5L101 22Z" fill="#F7F2FF" />
        <path d="m27 35 1.8 4.2L33 41l-4.2 1.8L27 47l-1.8-4.2L21 41l4.2-1.8L27 35Z" fill="#B8F5F5" />
      </g>
    </svg>
  )
}

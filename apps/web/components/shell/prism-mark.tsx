export function PrismMark({ size = 24 }: { size?: number } = {}) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 64 64"
      aria-hidden="true"
      focusable="false"
      fill="none"
      role="img"
    >
      <defs>
        <linearGradient id="prism-mark-main" x1="13" y1="8" x2="49" y2="58" gradientUnits="userSpaceOnUse">
          <stop stopColor="#E8F5F2" />
          <stop offset=".48" stopColor="#A9C8E8" />
          <stop offset="1" stopColor="#B8A7F0" />
        </linearGradient>
        <linearGradient id="prism-mark-left" x1="17" y1="14" x2="31" y2="55" gradientUnits="userSpaceOnUse">
          <stop stopColor="#DDF5F0" />
          <stop offset="1" stopColor="#76B8CC" />
        </linearGradient>
        <linearGradient id="prism-mark-right" x1="35" y1="12" x2="48" y2="55" gradientUnits="userSpaceOnUse">
          <stop stopColor="#D9D5FF" />
          <stop offset="1" stopColor="#8D83D2" />
        </linearGradient>
      </defs>
      <ellipse
        cx="32"
        cy="32"
        rx="27"
        ry="11.5"
        transform="rotate(-28 32 32)"
        stroke="#B8D9E8"
        strokeOpacity=".72"
        strokeWidth="2.2"
      />
      <path
        d="M32 5.5 49.5 22 44 49 32 59 20 49 14.5 22 32 5.5Z"
        fill="url(#prism-mark-main)"
        fillOpacity=".96"
      />
      <path d="M32 5.5 14.5 22 20 49 32 59V5.5Z" fill="url(#prism-mark-left)" />
      <path d="M32 5.5 49.5 22 44 49 32 59V5.5Z" fill="url(#prism-mark-right)" fillOpacity=".82" />
      <path d="m14.5 22 17.5 8 17.5-8M20 49l12-19 12 19M32 5.5V59" stroke="#F2F6FF" strokeOpacity=".78" strokeWidth="1.25" />
      <circle cx="54" cy="13" r="2.2" fill="#DDF7F2" />
    </svg>
  )
}

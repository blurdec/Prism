export function PrismMark({ size = 24 }: { size?: number } = {}) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 128 128"
      aria-hidden="true"
      focusable="false"
      fill="none"
    >
      <defs>
        <linearGradient id="prism-crystal-left" x1="28" y1="18" x2="62" y2="111" gradientUnits="userSpaceOnUse">
          <stop stopColor="#F5FFFF" />
          <stop offset=".48" stopColor="#BDEBF1" />
          <stop offset="1" stopColor="#8298D0" />
        </linearGradient>
        <linearGradient id="prism-crystal-right" x1="62" y1="12" x2="105" y2="112" gradientUnits="userSpaceOnUse">
          <stop stopColor="#F8F4FF" />
          <stop offset=".5" stopColor="#BDB3F3" />
          <stop offset="1" stopColor="#7774C7" />
        </linearGradient>
        <linearGradient id="prism-orbit-gradient" x1="8" y1="86" x2="119" y2="37" gradientUnits="userSpaceOnUse">
          <stop stopColor="#C8B5FF" />
          <stop offset=".48" stopColor="#F4F1FF" />
          <stop offset="1" stopColor="#9DE7F0" />
        </linearGradient>
        <linearGradient id="prism-orbit-back" x1="17" y1="35" x2="111" y2="93" gradientUnits="userSpaceOnUse">
          <stop stopColor="#A9A0F2" />
          <stop offset="1" stopColor="#B8F0F1" />
        </linearGradient>
      </defs>
      <path d="M64 8 100 49 64 119 28 49 64 8Z" fill="url(#prism-crystal-left)" fillOpacity=".96" />
      <path d="M64 8 100 49 64 119V8Z" fill="url(#prism-crystal-right)" />
      <path d="m28 49 36-9 36 9M64 8v32M28 49l36 70 36-70M64 40 47 61l17 58 17-58L64 40Z" stroke="#F9FCFF" strokeOpacity=".9" strokeWidth="1.6" />
      <path d="M18 83C27 105 91 106 111 68 126 39 88 22 56 28 31 32 10 47 12 62" stroke="url(#prism-orbit-back)" strokeOpacity=".7" strokeWidth="3.4" strokeLinecap="round" />
      <path d="M10 72C18 94 79 94 107 59 119 44 111 34 101 30" stroke="url(#prism-orbit-gradient)" strokeWidth="4.2" strokeLinecap="round" />
      <path d="M101 9v18M92 18h18M19 32v10M14 37h10M111 91v12M105 97h12" stroke="#F5F2FF" strokeWidth="1.7" strokeLinecap="round" />
      <circle cx="101" cy="18" r="2.2" fill="#FFFFFF" />
      <circle cx="20" cy="37" r="1.7" fill="#E9E2FF" />
    </svg>
  )
}

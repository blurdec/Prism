export function PrismMark({ size = 24 }: { size?: number } = {}) {
  return (
    <svg width={size} height={size} viewBox="0 0 64 64" aria-hidden="true" focusable="false">
      <path d="M21 47V19h14a9 9 0 0 1 0 18h-9" fill="none" stroke="#c4b5fd" strokeWidth="6" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M10 38a23 23 0 0 1 33-26" fill="none" stroke="#67e8f9" strokeWidth="2.5" strokeLinecap="round" />
      <path d="M53 24a23 23 0 0 1-26 31" fill="none" stroke="#818cf8" strokeWidth="2.5" strokeLinecap="round" />
      <circle cx="49" cy="16" r="3" fill="#a5f3fc" />
    </svg>
  )
}

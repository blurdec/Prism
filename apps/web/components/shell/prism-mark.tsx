export function PrismMark({ size = 24 }: { size?: number } = {}) {
  return (
    <svg width={size} height={size} viewBox="0 0 64 64" aria-hidden="true" focusable="false" fill="none" strokeWidth="6" strokeLinecap="round">
      <path d="M10 37l7-7" stroke="#a78bfa" />
      <path d="M22 45l7-25" stroke="#c4b5fd" />
      <path d="M35 48l7-32" stroke="#a5f3fc" />
      <path d="M48 38l6-11" stroke="#67e8f9" />
    </svg>
  )
}

export function PrismMark({ size = 24 }: { size?: number } = {}) {
  return (
    <svg width={size} height={size} viewBox="0 0 64 64" aria-hidden="true" focusable="false">
      <path d="M28 10 47 51H10Z" fill="#312e68" />
      <path d="M28 10 29 35 10 51Z" fill="#554bbb" />
      <path d="M29 35 47 51H10Z" fill="#242351" />
      <path d="M28 10 47 51H10Z" fill="none" stroke="#b9b1ff" strokeWidth="2.5" strokeLinejoin="round" />
      <path d="M4 34h25" stroke="#e0e7ff" strokeWidth="2.8" strokeLinecap="round" />
      <path d="m29 34 31-11" stroke="#67e8f9" strokeWidth="2.8" strokeLinecap="round" />
      <path d="m29 34 31 4" stroke="#a5b4fc" strokeWidth="2.8" strokeLinecap="round" />
      <path d="m29 34 27 17" stroke="#e1a8ff" strokeWidth="2.8" strokeLinecap="round" />
    </svg>
  )
}

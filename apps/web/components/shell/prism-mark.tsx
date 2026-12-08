/* eslint-disable @next/next/no-img-element -- static SVG logo; next/image adds nothing for vectors */

const LOGOTYPE_RATIO = 548.82 / 162

export function PrismMark({ size = 24 }: { size?: number } = {}) {
  return <img src="/brand/prism-fui-mark.svg" alt="" width={size} height={size} className="prism-brand-mark" />
}

/** The Michroma “Prism” logotype with its light flare. */
export function PrismLogotype({ height = 24, className = '' }: { height?: number; className?: string }) {
  return (
    <img
      src="/brand/prism-logotype.svg"
      alt="Prism"
      width={Math.round(height * LOGOTYPE_RATIO)}
      height={height}
      className={`prism-logotype ${className}`.trim()}
      style={{ height }}
    />
  )
}

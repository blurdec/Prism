import Image from 'next/image'

export function PrismMark({ size = 24 }: { size?: number } = {}) {
  return (
    <Image
      src="/brand/prism-circular-mark.webp"
      alt=""
      width={size}
      height={size}
      className="prism-brand-mark"
      unoptimized
    />
  )
}

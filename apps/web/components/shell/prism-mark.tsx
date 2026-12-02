import Image from 'next/image'
export function PrismMark({ size = 24 }: { size?: number } = {}) {
  return (
    <Image unoptimized
      className="prism-brand-mark"
      src="/brand/prism-avatar.webp?v=20261202-p"
      alt=""
      aria-hidden="true"
      width={size}
      height={size}
      decoding="async"
      loading="eager"
      style={{ width: size, height: size, objectFit: 'cover', objectPosition: 'center', display: 'block', borderRadius: 9 }}
    />
  )
}

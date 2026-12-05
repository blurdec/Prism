'use client'

import { Languages } from 'lucide-react'
import { useRouter } from 'next/navigation'
import { useTransition } from 'react'
import { useLocale } from '@/components/i18n/locale-provider'
import { localize, siteLocaleCookie } from '@/lib/i18n'

export function LanguageToggle({ className, onSwitch }: { className: string; onSwitch?: () => void }) {
  const locale = useLocale()
  const router = useRouter()
  const [pending, startTransition] = useTransition()
  const next = locale === 'en' ? 'th' : 'en'
  const label = localize(locale, 'เปลี่ยนเป็นภาษาอังกฤษ', 'Switch to Thai')

  return (
    <button type="button" className={className} aria-label={label} title={label} disabled={pending}
      onClick={() => {
        onSwitch?.()
        document.cookie = `${siteLocaleCookie}=${next}; Path=/; Max-Age=31536000; SameSite=Lax${location.protocol === 'https:' ? '; Secure' : ''}`
        startTransition(() => router.refresh())
      }}>
      <Languages size={17} aria-hidden />{locale.toUpperCase()}
    </button>
  )
}

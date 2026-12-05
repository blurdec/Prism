'use client'

import { RotateCw } from 'lucide-react'
import { useRouter } from 'next/navigation'
import { useEffect, useState, useTransition } from 'react'

/**
 * Reloads the server data without spamming Discord: disabled while the page reloads and, when Discord sent Retry-After,
 * until that many seconds have passed. Labels come from the server so they follow the page locale.
 */
export function RetryButton({ retryAfter, label, waitLabel, loadingLabel, className = 'button mt-4 min-h-11' }: {
  retryAfter?: number | null
  label: string
  /** Shown while counting down; "{seconds}" is replaced with the remaining seconds. */
  waitLabel: string
  loadingLabel: string
  className?: string
}) {
  const router = useRouter()
  const [pending, startTransition] = useTransition()
  const [remaining, setRemaining] = useState(() => Math.max(0, Math.ceil(retryAfter ?? 0)))

  // Re-arm after every reload: a retry that is still rate-limited comes back with the same retryAfter value.
  useEffect(() => {
    if (!pending) setRemaining(Math.max(0, Math.ceil(retryAfter ?? 0)))
  }, [retryAfter, pending])

  useEffect(() => {
    if (remaining <= 0) return
    const timer = setTimeout(() => setRemaining(value => value - 1), 1000)
    return () => clearTimeout(timer)
  }, [remaining])

  const waiting = remaining > 0
  return (
    <button type="button" className={className} disabled={pending || waiting} aria-disabled={pending || waiting}
      onClick={() => startTransition(() => router.refresh())}>
      <RotateCw size={16} strokeWidth={1.5} absoluteStrokeWidth aria-hidden className={pending ? 'animate-spin' : undefined} />
      <span>{pending ? loadingLabel : waiting ? waitLabel.replace('{seconds}', String(remaining)) : label}</span>
    </button>
  )
}

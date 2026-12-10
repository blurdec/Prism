'use client'

import { useEffect, useRef, useState, type MouseEvent } from 'react'
import { useRouter } from 'next/navigation'
import { oauthReturnPath } from '@/lib/discord/oauth'

const channelKey = 'prism-discord-result'
type Flow = 'login' | 'invite'
type Result = 'success' | 'failed' | 'unavailable' | 'unverified'

export function useDiscordPopup() {
  const router = useRouter()
  const pending = useRef<{ flow: Flow; started: number; window: Window } | null>(null)
  const [notice, setNotice] = useState('')
  const [signedIn, setSignedIn] = useState(false)

  useEffect(() => {
    const url = new URL(window.location.href)
    const auth = url.searchParams.get('auth')
    if (auth && !url.pathname.includes('/dashboard')) { url.searchParams.delete('auth'); window.history.replaceState(window.history.state, '', url.href) }
    const sync = () => { void fetch('/api/auth/session', { cache: 'no-store' }).then(response => response.ok ? response.json() : null).then(data => { if (data && typeof data.signedIn === 'boolean') { setSignedIn(data.signedIn); if (auth === 'success' && data.signedIn) setNotice('Signed in with Discord.'); else if (auth === 'failed' || auth === 'unavailable') setNotice('Discord authorization was not completed. You can try again.') } }).catch(() => {}) }
    sync()
    window.addEventListener('focus', sync)
    function receive(value: unknown) {
      const current = pending.current
      if (!current || typeof value !== 'object' || value === null || !('flow' in value) || value.flow !== current.flow
        || !('at' in value) || typeof value.at !== 'number' || value.at < current.started || value.at > Date.now() + 1000
        || !('result' in value) || !['success', 'failed', 'unavailable', 'unverified'].includes(String(value.result))) return
      const result = value.result as Result
      pending.current = null
      if (result === 'success') {
        sync()
        setNotice(current.flow === 'login' ? 'Signed in with Discord.' : 'Prism was invited successfully.')
        router.refresh()
      } else {
        setNotice(result === 'unverified' ? 'The Discord installation could not be verified.' : 'Discord authorization was not completed. You can try again.')
      }
    }
    function onStorage(event: StorageEvent) {
      if (event.key !== channelKey || !event.newValue) return
      try { receive(JSON.parse(event.newValue)) } catch { /* Ignore malformed UI notifications. */ }
    }
    window.addEventListener('storage', onStorage)
    let channel: BroadcastChannel | undefined
    try { channel = new BroadcastChannel(channelKey); channel.onmessage = event => receive(event.data) } catch { /* Storage event remains available. */ }
    return () => { window.removeEventListener('storage', onStorage); window.removeEventListener('focus', sync); channel?.close() }
  }, [router])

  function open(event: MouseEvent<HTMLAnchorElement>, flow: Flow) {
    if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return
    const existing = pending.current
    if (existing && !existing.window.closed) {
      event.preventDefault()
      existing.window.focus()
      return
    }
    const url = new URL(event.currentTarget.href)
    const current = new URL(window.location.href)
    const view = current.searchParams.get('view')
    const returnTo = flow === 'login' && view ? oauthReturnPath(current.pathname + '?view=' + view) : undefined
    if (returnTo) url.searchParams.set('returnTo', returnTo)
    // Phones and tablets sign in in the same tab: a popup there opens as another tab, and Discord's app can
    // send the callback to a different browser, which loses the sign-in cookie.
    if (window.matchMedia('(pointer: coarse)').matches || window.innerWidth < 768) {
      event.preventDefault()
      window.location.assign(url.href)
      return
    }
    const width = 520
    const height = 760
    const left = Math.max(0, Math.round(window.screenX + (window.outerWidth - width) / 2))
    const top = Math.max(0, Math.round(window.screenY + (window.outerHeight - height) / 2))
    const popup = window.open('about:blank', '_blank', `popup=yes,width=${width},height=${height},left=${left},top=${top}`)
    event.preventDefault()
    if (!popup) {
      window.location.assign(url.href)
      return
    }
    const fallback = url.href
    url.searchParams.set('popup', '1')
    pending.current = { flow, started: Date.now(), window: popup }
    setNotice('Complete authorization in the Discord window.')
    try {
      popup.opener = null
      popup.location.replace(url.href)
    } catch {
      popup.close()
      pending.current = null
      window.location.assign(fallback)
    }
  }

  return { open, notice, signedIn }
}

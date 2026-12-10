'use client'

import { Plus, Save, Send, Trash2 } from 'lucide-react'
import { liveUrl, notificationAccountLimit as freeAccountLimit, notificationPlatforms, parseExternalRule, platformNames, sourceId, type ExternalRule, type NotificationPlatform } from '@/lib/notifications/platforms'
import { EmbedPreview } from './embed-preview'
import { ChannelPicker, EmptyState, SampleBadge } from './form-kit'
import { useEffect, useId, useRef, useState, type FormEvent } from 'react'
import { useLocale } from '@/components/i18n/locale-provider'
import { localize, type Locale, type Localized } from '@/lib/i18n'
import {
  isTwitchLogin, notificationTemplateLimits, notificationTemplateTokens, parseNotificationRuleInput, renderNotificationTemplate,
  type NotificationRule, type NotificationRuleInput, type NotificationTemplate,
} from '@/lib/notifications/template'
import { retryGet } from '@/lib/dashboard/retry-get'

const errors = {
  unavailable: { th: 'ระบบแจ้งเตือนของเซิร์ฟเวอร์ยังไม่ได้ตั้งค่า', en: 'Live notifications have not been configured.' },
  unauthorized: { th: 'กรุณาเข้าสู่ระบบ Discord อีกครั้ง', en: 'Sign in with Discord again.' },
  forbidden: { th: 'บัญชีของคุณไม่มีสิทธิ์จัดการเซิร์ฟเวอร์นี้', en: 'Your account cannot manage this server.' },
  invalid_content_type: { th: 'รูปแบบการบันทึกไม่ถูกต้อง โปรดโหลดหน้านี้ใหม่', en: 'The submission format is invalid. Reload this page.' },
  request_too_large: { th: 'ข้อความยาวเกินกำหนด', en: 'The message is too long.' },
  invalid_request: { th: 'ตรวจข้อมูลช่องต้นทาง ID ห้อง Discord และข้อความก่อนบันทึก', en: 'Check the account format, choose a Discord channel, and make sure the message isn’t empty.' },
  invalid_channel: { th: 'เลือกห้องข้อความที่ Prism ส่ง Embed ได้ในเซิร์ฟเวอร์นี้', en: 'Choose a text channel in this server where Prism can send embeds.' },
  twitch_user_not_found: { th: 'ไม่พบช่อง Twitch นี้', en: 'This Twitch channel was not found.' },
  rate_limited: { th: 'รอสักครู่แล้วลองบันทึกอีกครั้ง', en: 'Wait a moment before saving again.' },
  account_exists: { th: 'ติดตามบัญชีนี้อยู่แล้ว เลือกบัญชีจากรายการเพื่อแก้ไข', en: 'This account is already tracked. Select it from the list to edit it.' },
  uploads_unavailable: { th: 'แจ้งเตือนคลิปใหม่ยังใช้ไม่ได้ เจ้าของเซิร์ฟเวอร์ต้อง apply migration 20261205000700 ก่อน ปิดตัวเลือกนี้แล้วบันทึกส่วนอื่นได้', en: 'Upload alerts are not available yet: migration 20261205000700 must be applied first. Turn the option off to save the rest.' },
  account_limit: { th: 'ถึงจำนวนบัญชีสูงสุดของแพลตฟอร์มแล้ว', en: 'This platform has reached its account limit.' },
  upstream_failed: { th: 'บันทึกไม่สำเร็จ โปรดลองอีกครั้ง', en: 'Could not save the alert. Try again.' },
  not_found: { th: 'บันทึกบัญชีนี้ก่อนส่งข้อความทดสอบ', en: 'Save this account before sending a test.' },
  test_failed: { th: 'Discord ไม่รับข้อความทดสอบ ตรวจสิทธิ์ของ Prism ในห้องนั้น', en: 'Discord did not accept the test message. Check Prism’s permissions in that channel.' },
} satisfies Record<string, Localized>

type ErrorCode = keyof typeof errors
type MessageField = Exclude<keyof NotificationTemplate, 'color'>
type EditorState = 'loading' | 'ready' | 'saving' | 'saved' | 'removed' | 'load-error'

type AlertChannel = { id: string; name: string; canEmbed: boolean }
type Delivery = { source: string; state: 'pending' | 'sending' | 'sent' | 'failed' | 'uncertain'; updatedAt: string }

const deliveryLabels = { pending: 'Queued', sending: 'Sending', sent: 'Sent', failed: 'Failed', uncertain: 'Unconfirmed' } as const

type SavedRule = NotificationRuleInput | ExternalRule
type Account = Draft & { subscriptionStatus?: string | null }
type Draft = Omit<NotificationRuleInput, 'twitchLogin'> & { source: string; uploads: boolean }

function accountFromRule(rule: SavedRule): Account {
  return {
    guildId: rule.guildId, channelId: rule.channelId, enabled: rule.enabled, template: rule.template,
    source: 'source' in rule ? rule.source : rule.twitchLogin, uploads: 'uploads' in rule ? rule.uploads : false,
    subscriptionStatus: 'subscriptionStatus' in rule && typeof rule.subscriptionStatus === 'string' ? rule.subscriptionStatus : null,
  }
}

function defaultRule(guildId: string, locale: Locale, platform: NotificationPlatform): Draft {
  return {
    guildId, source: '', channelId: '', enabled: false, uploads: false,
    template: {
      content: platform === 'rss' ? localize(locale, '{streamer} โพสต์ใหม่', 'New post from {streamer}') : localize(locale, '{streamer} เริ่มไลฟ์แล้ว', '{streamer} just went live'),
      title: '{title}',
      description: platform === 'rss' ? localize(locale, 'อ่านต่อ {url}', 'Read more {url}') : platform === 'twitch'
        ? localize(locale, 'หมวดเกม {game}\nดูไลฟ์ {url}', 'Category {game}\nWatch live {url}')
        : localize(locale, 'ดูไลฟ์บน {platform} {url}', 'Watch live on {platform} {url}'),
      color: '#a78bfa',
    },
  }
}

function errorCode(value: unknown): ErrorCode {
  return typeof value === 'string' && Object.hasOwn(errors, value) ? value as ErrorCode : 'upstream_failed'
}

export function NotificationEditor(props: { guildId: string; preview: boolean }) {
  const locale = useLocale()
  const [platform, setPlatform] = useState<NotificationPlatform>('twitch')
  return (
    <div className="min-w-0 space-y-4">
      <label className="grid w-full max-w-60 gap-1 text-sm font-medium">
        {localize(locale, 'แพลตฟอร์มไลฟ์', 'Live platform')}
        <select className="field" value={platform} onChange={event => {
          const next = notificationPlatforms.find(option => option === event.target.value)
          if (next) setPlatform(next)
        }}>
          {notificationPlatforms.map(option => <option key={option} value={option}>{platformNames[option]}</option>)}
        </select>
      </label>
      <PlatformNotificationEditor key={platform} {...props} platform={platform} />
    </div>
  )
}

function PlatformNotificationEditor({ guildId, preview, platform }: {
  guildId: string; preview: boolean; platform: NotificationPlatform
}) {
  const locale = useLocale()
  const t = (th: string, en: string) => localize(locale, th, en)
  const id = useId()
  const editor = useRef<HTMLFormElement>(null)
  const storageKey = platform === 'twitch' ? `prism-alert-draft:${guildId}` : `prism-alert-draft:${guildId}:${platform}`
  const [draft, setDraft] = useState(() => defaultRule(guildId, locale, platform))
  const [accounts, setAccounts] = useState<Account[]>([])
  const [selected, setSelected] = useState('')
  const [channels, setChannels] = useState<AlertChannel[] | null>(null)
  const [deliveries, setDeliveries] = useState<Delivery[] | null>(null)
  const [field, setField] = useState<MessageField>('description')
  const [state, setState] = useState<EditorState>('loading')
  const [problem, setProblem] = useState<ErrorCode | null>(null)
  const [testState, setTestState] = useState<'idle' | 'sending' | 'sent'>('idle')
  const [providerReady, setProviderReady] = useState(true)
  const [notificationAccountLimit, setAccountLimit] = useState<number>(freeAccountLimit)
  const [retry, setRetry] = useState(0)
  // A new Twitch account needs Twitch's API to find the broadcaster, so it can't be saved until Twitch is connected.
  const twitchBlocked = !preview && platform === 'twitch' && !providerReady

  useEffect(() => {
    if (preview) {
      try {
        const value: unknown = JSON.parse(localStorage.getItem(storageKey) ?? 'null')
        const parsed = (Array.isArray(value) ? value : [value]).flatMap(entry => {
          const rule = platform === 'twitch' ? parseNotificationRuleInput(entry) : parseExternalRule(entry)
          return rule?.guildId === guildId ? [accountFromRule(rule)] : []
        })
        setAccounts(parsed)
        const first = parsed[0]
        if (first) {
          setSelected(first.source)
          setDraft(first)
        }
      } catch {
        // Drafts may be unavailable when storage is disabled.
      }
      setState('ready')
      return
    }

    const controller = new AbortController()
    async function load() {
      try {
        const response = await retryGet(`/api/notifications?guildId=${encodeURIComponent(guildId)}&platform=${platform}`, { cache: 'no-store', headers: { 'accept-language': locale }, signal: AbortSignal.any([controller.signal, AbortSignal.timeout(15_000)]) })
        const result = await response.json() as { rules?: (NotificationRule | ExternalRule)[]; rule?: NotificationRule | ExternalRule | null; code?: unknown; providerReady?: boolean; channels?: AlertChannel[] | null; deliveries?: Delivery[] | null; accountLimit?: number }
        if (controller.signal.aborted) return
        if (!response.ok) {
          setProblem(errorCode(result.code))
          setState('load-error')
          return
        }
        setProviderReady(result.providerReady !== false)
        if (typeof result.accountLimit === 'number') setAccountLimit(result.accountLimit)
        setChannels(result.channels ?? null)
        setDeliveries(result.deliveries ?? null)
        const loaded = (result.rules ?? (result.rule ? [result.rule] : [])).map(accountFromRule)
        setAccounts(loaded)
        const first = loaded[0]
        if (first) {
          setSelected(first.source)
          setDraft(first)
        }
        setState('ready')
      } catch {
        if (!controller.signal.aborted) {
          setProblem('upstream_failed')
          setState('load-error')
        }
      }
    }
    void load()
    return () => controller.abort()
  }, [guildId, locale, platform, preview, retry, storageKey])

  const working = state === 'loading' || state === 'saving' || state === 'load-error'
  const subscription = accounts.find(account => account.source === selected)?.subscriptionStatus

  function chooseAccount(source: string) {
    setSelected(source)
    setTestState('idle')
    setDraft(accounts.find(account => account.source === source) ?? defaultRule(guildId, locale, platform))
    setField('description')
    setProblem(null)
    setState('ready')
  }

  function storePreview(list: Account[]) {
    localStorage.setItem(storageKey, JSON.stringify(list.map(({ guildId, source, channelId, enabled, template }) => ({
      guildId, channelId, enabled, template, ...(platform === 'twitch' ? { twitchLogin: source } : { platform, source }),
    }))))
  }

  function keepAccount(saved: SavedRule) {
    const account = accountFromRule(saved)
    const next = [...accounts.filter(item => item.source !== account.source), account].sort((a, b) => a.source.localeCompare(b.source))
    if (preview) storePreview(next)
    if (accounts.find(item => item.source === account.source)?.channelId !== account.channelId) {
      setDeliveries(current => current?.filter(delivery => delivery.source !== account.source) ?? null)
    }
    setAccounts(next)
    setSelected(account.source)
    setDraft(account)
    setState('saved')
  }

  async function remove() {
    if (!selected || working || !window.confirm(t(
      `ลบการแจ้งเตือนของ ${selected} หรือไม่`, `Remove live alerts for ${selected}?`,
    ))) return

    setProblem(null)
    setState('saving')
    try {
      const next = accounts.filter(account => account.source !== selected)
      if (preview) storePreview(next)
      else {
        const query = new URLSearchParams({ guildId, platform, source: selected })
        const response = await fetch(`/api/notifications?${query}`, { method: 'DELETE', signal: AbortSignal.timeout(15_000) })
        if (!response.ok) {
          const failure = await response.json() as { code?: unknown }
          setProblem(errorCode(failure.code))
          setState('ready')
          return
        }
      }
      setDeliveries(current => current?.filter(delivery => delivery.source !== selected) ?? null)
      setAccounts(next)
      setSelected(next[0]?.source ?? '')
      setDraft(next[0] ?? defaultRule(guildId, locale, platform))
      setState('removed')
    } catch {
      setProblem('upstream_failed')
      setState('ready')
    }
  }

  async function sendTest() {
    if (!selected || working || testState === 'sending') return
    setProblem(null)
    setTestState('sending')
    try {
      const query = new URLSearchParams({ guildId, platform, source: selected })
      const response = await fetch(`/api/notifications?${query}`, { method: 'POST', signal: AbortSignal.timeout(15_000) })
      if (!response.ok) {
        const failure = await response.json().catch(() => ({})) as { code?: unknown }
        setProblem(errorCode(failure.code))
        setTestState('idle')
        return
      }
      setTestState('sent')
    } catch {
      setProblem('upstream_failed')
      setTestState('idle')
    }
  }

  function updateTemplate<K extends keyof NotificationTemplate>(key: K, value: NotificationTemplate[K]) {
    setDraft(current => ({ ...current, template: { ...current.template, [key]: value } }))
    if (state === 'saved') setState('ready')
  }

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (state === 'saving' || state === 'loading' || state === 'load-error') return
    const { source, guildId, channelId, enabled, template, uploads } = draft
    const settings = { guildId, channelId, enabled, template }
    const input = platform === 'twitch' ? parseNotificationRuleInput({ ...settings, twitchLogin: source.trim() })
      : parseExternalRule({ ...settings, platform, source, ...(platform === 'youtube' ? { uploads } : {}) })
    if (!input) {
      setProblem('invalid_request')
      return
    }
    const account = accountFromRule(input)
    if (!selected && (accounts.length >= notificationAccountLimit || accounts.some(item => item.source === account.source))) {
      setProblem(accounts.some(item => item.source === account.source) ? 'account_exists' : 'account_limit')
      return
    }
    setProblem(null)
    if (preview) {
      try {
        keepAccount(input)
      } catch {
        setProblem('upstream_failed')
      }
      return
    }

    setState('saving')
    try {
      const response = await fetch(selected ? '/api/notifications' : '/api/notifications?create=true', {
        method: 'PUT',
        headers: { 'content-type': 'application/json', 'accept-language': locale },
        body: JSON.stringify(input),
        signal: AbortSignal.timeout(15_000),
      })
      const result = await response.json() as { rule?: NotificationRule | ExternalRule; code?: unknown }
      if (!response.ok || !result.rule) {
        setProblem(errorCode(result.code))
        setState('ready')
        return
      }
      keepAccount(result.rule)
    } catch {
      setProblem('upstream_failed')
      setState('ready')
    }
  }

  const sampleSource = platform === 'twitch'
    ? (isTwitchLogin(draft.source.trim()) ? draft.source.trim().toLowerCase() : 'prism_live')
    : (sourceId(platform, draft.source) ?? (platform === 'youtube' ? 'UCxxxxxxxxxxxxxxxxxxxxxx' : platform === 'rss' ? 'https://example.com/feed.xml' : 'prism_live'))
  const sample = renderNotificationTemplate(draft.template, {
    streamer: platform === 'rss' ? 'Prism Blog' : draft.source.trim() || 'Prism', twitchLogin: platform === 'twitch' ? sampleSource : '',
    account: sampleSource, platform: platformNames[platform],
    url: platform === 'twitch' ? `https://www.twitch.tv/${sampleSource}` : liveUrl({ platform, source: sampleSource, streamId: 'examplelive', url: platform === 'rss' ? 'https://example.com/posts/new' : undefined }),
    title: platform === 'rss' ? t('อัปเดตใหม่ประจำสัปดาห์', 'This week’s update') : t('มาเปิดเพลงและคุยกัน', 'Music and community night'), game: platform === 'twitch' ? 'Just Chatting' : '',
  })
  const sourceLabel = platform === 'rss' ? t('ลิงก์ฟีด RSS หรือ Atom', 'RSS or Atom feed link') : platform === 'youtube' ? t('ID ช่อง YouTube', 'YouTube channel ID')
    : platform === 'tiktok' ? t('ชื่อผู้ใช้ TikTok', 'TikTok username') : t('ชื่อผู้ใช้ Twitch', 'Twitch username')
  const sourceExample = platform === 'rss' ? 'e.g. https://example.com/feed.xml' : platform === 'youtube' ? 'e.g. UCxxxxxxxxxxxxxxxxxxxxxx' : platform === 'tiktok' ? 'e.g. prism.live' : 'e.g. prism_live'
  const sourceHint = platform === 'rss'
    ? t('ลิงก์ https ของฟีดข่าว บล็อก Reddit (เติม .rss ท้ายลิงก์) หรือ Bluesky (ลิงก์โปรไฟล์ + /rss) Prism เช็คทุก 10 นาที และไม่ประกาศโพสต์เก่าที่มีอยู่ก่อนเพิ่ม', 'The https link of a news, blog, Reddit (add .rss to the link) or Bluesky (profile link + /rss) feed. Prism checks every 10 minutes and never announces posts that existed before you added it.')
    : platform === 'youtube'
    ? t('ID ช่องขึ้นต้นด้วย UC ยาว 24 ตัว ดูได้ที่ YouTube Studio → การตั้งค่า → ช่อง → ขั้นสูง (ไม่ใช่ @handle)', 'The channel ID starts with UC and is 24 characters. Find it in YouTube Studio → Settings → Channel → Advanced settings (not your @handle).')
    : platform === 'tiktok' ? t('ชื่อผู้ใช้หลัง @ ในลิงก์โปรไฟล์ tiktok.com/@ชื่อ', 'The username after @ in your profile link, tiktok.com/@name. The @ is optional.')
      : t('ชื่อในลิงก์ช่อง twitch.tv/ชื่อ ตัวอักษร ตัวเลข หรือ _ ไม่เกิน 25 ตัว', 'The name in your channel link, twitch.tv/name. Letters, numbers or _, up to 25 characters.')
  const visibleTokens = notificationTemplateTokens.filter(token => platform === 'twitch' || (token !== 'twitchLogin' && token !== 'game'))
  const isFeed = platform === 'rss'
  const tokenHelp: Record<(typeof notificationTemplateTokens)[number], string> = {
    streamer: isFeed ? t('ชื่อฟีด', 'Feed name') : t('ชื่อที่แสดงของสตรีมเมอร์', 'Streamer display name'), twitchLogin: t('ชื่อผู้ใช้ Twitch', 'Twitch username'),
    account: t('บัญชีต้นทาง', 'Tracked account'), platform: t('ชื่อแพลตฟอร์ม', 'Platform name'), url: isFeed ? t('ลิงก์โพสต์', 'Link to the post') : t('ลิงก์ไลฟ์', 'Link to the stream'),
    title: isFeed ? t('หัวข้อโพสต์', 'Post title') : t('ชื่อไลฟ์', 'Stream title'), game: t('หมวดเกมบน Twitch', 'Twitch category'),
  }
  const fields = [
    { key: 'content', label: t('ข้อความเหนือการ์ด', 'Message above the embed'), rows: 2 },
    { key: 'title', label: t('หัวข้อ Embed', 'Embed title'), rows: 1 },
    { key: 'description', label: t('รายละเอียด Embed', 'Embed description'), rows: 4 },
  ] as const

  return (
    <div className="grid min-w-0 gap-4 xl:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)]">
      {!preview && accounts.length > 0 && <section className="panel min-w-0 xl:col-span-2" aria-labelledby={`${id}-summary`}>
        <h3 id={`${id}-summary`} className="mb-3 text-base font-semibold">{platformNames[platform]} delivery overview</h3>
        <ul className="grid gap-2 sm:grid-cols-2">
          {accounts.map(account => {
            const channel = channels?.find(item => item.id === account.channelId)
            const delivery = deliveries?.find(item => item.source === account.source)
            return <li key={account.source} className="min-w-0 rounded-lg border border-white/10 p-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h4 className="min-w-0 break-words text-sm font-semibold">{account.source}</h4>
                <button disabled={working} className="button min-h-10" type="button" onClick={() => { chooseAccount(account.source); editor.current?.focus() }}
                  aria-label={`Edit ${account.source}`}>Edit</button>
              </div>
              <p className="muted mt-1 break-words text-xs">{account.enabled ? 'Enabled' : 'Paused'} · {channel ? `#${channel.name}` : `Channel ${account.channelId}`}</p>
              <p className="mt-2 text-sm">
                {delivery ? <>{deliveryLabels[delivery.state]} · <time dateTime={delivery.updatedAt}>{new Date(delivery.updatedAt).toLocaleString('en', { timeZone: 'UTC' })} UTC</time></>
                  : deliveries === null ? 'Delivery status unavailable' : 'No delivery recorded'}
              </p>
            </li>
          })}
        </ul>
      </section>}
      {!preview && state === 'ready' && accounts.length === 0 && <div className="xl:col-span-2"><EmptyState
        title={t(`ยังไม่ได้ติดตามบัญชี ${platformNames[platform]}`, `No ${platformNames[platform]} accounts yet`)}
        reason={providerReady ? t('ยังไม่มีบัญชีที่ตั้งแจ้งเตือนไว้สำหรับแพลตฟอร์มนี้', 'Nothing is set up to post alerts for this platform.')
          : twitchBlocked ? t('Prism ยังไม่ได้เชื่อมกับ Twitch จึงยังเพิ่มบัญชี Twitch ไม่ได้', 'Prism isn’t connected to Twitch yet, so Twitch accounts can’t be added.')
          : t('เจ้าของบอทยังไม่ได้ตั้ง credential ของแพลตฟอร์มนี้ จึงบันทึกได้แต่ยังเปิดแจ้งเตือนไม่ได้', 'The bot owner hasn’t set up this platform’s credentials, so alerts can be saved but not switched on yet.')}
        action={twitchBlocked ? t('ใช้ YouTube หรือ TikTok ไปก่อน หรือให้เจ้าของบอทเชื่อม Twitch', 'Use YouTube or TikTok for now, or ask the bot owner to connect Twitch.')
          : t('กรอกบัญชีและเลือกห้องด้านล่าง แล้วกดบันทึก', 'Enter the account and choose a channel below, then save.')} /></div>}
      <form ref={editor} tabIndex={-1} className="panel min-w-0 space-y-4" onSubmit={save}>
        <div>
          <h3 className="text-base font-semibold">{t('แก้ไขข้อความแจ้งเตือน', 'Edit notification')}</h3>
          <p className="muted mt-1 text-sm">
            {preview
              ? t('บันทึกแบบร่างในเบราว์เซอร์นี้ การทดลองนี้ไม่ส่งข้อความไป Discord', 'Drafts stay in this browser. The preview does not send a Discord message.')
              : t('กำหนดบัญชีต้นทาง ห้อง Discord และข้อความแยกสำหรับแต่ละแพลตฟอร์ม', 'Set a separate account, Discord channel, and message for each platform.')}
          </p>
        </div>
        <div className="flex flex-wrap items-end gap-2">
          <label className="grid min-w-0 flex-1 gap-1 text-sm font-medium">
            {t('บัญชีที่ติดตาม', 'Tracked accounts')} ({accounts.length}/{notificationAccountLimit})
            <select className="field w-full" disabled={working} value={selected} onChange={event => chooseAccount(event.target.value)}>
              <option value="" disabled={accounts.length >= notificationAccountLimit}>{t('บัญชีใหม่', 'New account')}</option>
              {accounts.map(account => <option key={account.source} value={account.source}>{account.source}{account.enabled ? '' : t(' (พักไว้)', ' (Paused)')}</option>)}
            </select>
          </label>
          <button type="button" className="button" onClick={() => chooseAccount('')} disabled={working || !selected || accounts.length >= notificationAccountLimit}>
            <Plus size={16} aria-hidden="true" /> {t('เพิ่มบัญชี', 'Add account')}
          </button>
          {selected && !preview && <button type="button" className="button" onClick={() => void sendTest()} disabled={working || testState === 'sending'}
            title={t('ส่งข้อความที่บันทึกไว้ไปห้องของบัญชีนี้ 1 ครั้ง พร้อมป้าย [TEST]', 'Send the saved message once to this account’s channel, labelled [TEST]')}>
            <Send size={16} aria-hidden="true" /> {testState === 'sending' ? t('กำลังส่ง', 'Sending') : t('ส่งข้อความทดสอบ', 'Send test')}
          </button>}
          {selected && <button type="button" className="button" onClick={() => void remove()} disabled={working}>
            <Trash2 size={16} aria-hidden="true" /> {t('นำออก', 'Remove')}
          </button>}
        </div>
        <fieldset className="min-w-0 space-y-4 disabled:opacity-60" disabled={working}>
          <div className="grid min-w-0 gap-1 text-sm font-medium">
            <label htmlFor={`${id}-source`}>{sourceLabel}</label>
            <input className="field min-h-11 w-full" id={`${id}-source`} autoCapitalize="none" spellCheck={false} maxLength={platform === 'rss' ? 500 : platform === 'youtube' ? 24 : 25} readOnly={!!selected} required
              placeholder={sourceExample} aria-describedby={`${id}-source-help`}
              value={draft.source} onChange={event => { setDraft({ ...draft, source: event.target.value }); setState('ready') }} />
            <span id={`${id}-source-help`} className="muted text-xs font-normal leading-relaxed">{selected ? t('เปลี่ยนบัญชีไม่ได้ ให้นำออกแล้วเพิ่มใหม่', 'The account can’t be renamed. Remove it and add the new one instead.') : sourceHint}</span>
          </div>
          <ChannelPicker label={t('ห้อง Discord ที่จะโพสต์แจ้งเตือน', 'Discord channel for alerts')} value={draft.channelId}
            channels={preview ? [] : channels?.map(channel => ({ id: channel.id, name: channel.name + (channel.canEmbed ? '' : ' (text only, no embeds)'), type: 0 })) ?? null}
            empty={t('เลือกห้องที่ Prism ส่งข้อความได้', 'Choose a channel Prism can post in')}
            hint={t('รายการนี้แสดงเฉพาะห้องที่ Prism มองเห็นและส่งข้อความได้', 'Only channels Prism can see and post in are listed.')}
            onChange={channelId => { setDraft(current => ({ ...current, channelId })); setState('ready') }} />
          {fields.map(({ key, label, rows }) => (
            <label key={key} htmlFor={`${id}-${key}`} className="grid min-w-0 gap-1 text-sm font-medium">
              {label}
              <textarea className="field w-full resize-y" id={`${id}-${key}`} rows={rows} maxLength={notificationTemplateLimits[key]}
                onFocus={() => setField(key)} value={draft.template[key]} onChange={event => updateTemplate(key, event.target.value)} />
            </label>
          ))}
          <div>
            <p className="muted mb-2 text-xs">{t('กดเพื่อแทรกตัวแปรในช่องข้อความที่เลือกล่าสุด ระบบจะแทนค่าจริงตอนส่ง', 'Click to insert a variable into the last focused message field. Prism fills in the real value when it posts.')}</p>
            <div className="flex flex-wrap gap-1.5">
              {visibleTokens.map(token => (
                <button key={token} type="button" className="button min-h-9 gap-1.5 px-2 py-1 text-xs" title={tokenHelp[token]}
                  onClick={() => updateTemplate(field, (draft.template[field] + `{${token}}`).slice(0, notificationTemplateLimits[field]))}>
                  <span className="font-mono">{`{${token}}`}</span><span className="muted">{tokenHelp[token]}</span>
                </button>
              ))}
            </div>
          </div>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <label className="flex items-center gap-2 text-sm font-medium" htmlFor={`${id}-color`}>
              <input id={`${id}-color`} type="color" className="h-9 w-10 bg-transparent" value={draft.template.color}
                onChange={event => updateTemplate('color', event.target.value)} />{t('สีขอบ Embed', 'Embed accent')}
            </label>
            <label className="flex items-center gap-2 text-sm font-medium">
              <input type="checkbox" className="size-4 accent-indigo-400" checked={draft.enabled}
                disabled={!preview && !providerReady && !draft.enabled}
                onChange={event => { setDraft({ ...draft, enabled: event.target.checked }); setState('ready') }} />
              {t('เปิดแจ้งเตือนเมื่อเริ่มไลฟ์', 'Enable live alerts')}
            </label>
            {platform === 'youtube' && <label className="flex min-h-11 items-center gap-2 text-sm font-medium">
              <input type="checkbox" className="size-4 accent-indigo-400" checked={draft.uploads}
                onChange={event => { setDraft({ ...draft, uploads: event.target.checked }); setState('ready') }} />
              <span>{t('แจ้งคลิปใหม่ด้วย', 'Also announce new uploads')}
                <span className="muted block text-xs font-normal">{t('โพสต์ข้อความ “อัปโหลดวิดีโอใหม่” ในห้องเดียวกัน ตรวจทุก 30 นาที ไม่รวมไลฟ์และพรีเมียร์', 'Posts a “New video” message in the same channel. Checked every 30 minutes; streams and premieres are excluded.')}</span></span>
            </label>}
          </div>
          <button className="button button-primary" type="submit" disabled={twitchBlocked && !selected}><Save size={16} aria-hidden="true" />
            {state === 'saving' ? t('กำลังบันทึก', 'Saving') : preview ? t('บันทึกแบบร่าง', 'Save draft') : t('บันทึกการแจ้งเตือน', 'Save alert')}
          </button>
        </fieldset>
        {!preview && !providerReady && state !== 'loading' && <p role="status" className="muted text-sm">
          {platform === 'rss'
            ? t('RSS ต้องมีตัวตั้งเวลาของเว็บไซต์ (Production หรือ CRON_SECRET) ก่อนเปิดแจ้งเตือน', 'RSS needs the site scheduler (Production or CRON_SECRET) before alerts can be switched on.')
            : platform === 'tiktok'
            ? t('TikTok LIVE ต้องตั้งค่าตัวเชื่อมต่อที่ได้รับอนุญาตก่อนเปิดแจ้งเตือน', 'TikTok LIVE needs an authorized connector before you can enable alerts.')
            : platform === 'youtube'
              ? t('YouTube ต้องมี YouTube Data API key บนเว็บไซต์ก่อนเปิดแจ้งเตือน บัญชีที่บันทึกไว้จะรอในสถานะพัก', 'YouTube needs a YouTube Data API key on the site before alerts can be switched on. Saved accounts wait, paused.')
              : t('เจ้าของบอทต้องตั้ง TWITCH_CLIENT_ID, TWITCH_CLIENT_SECRET และ TWITCH_EVENTSUB_SECRET บนเว็บไซต์ก่อน จึงจะเพิ่มบัญชี Twitch ได้', 'The bot owner sets TWITCH_CLIENT_ID, TWITCH_CLIENT_SECRET and TWITCH_EVENTSUB_SECRET on the site before Twitch accounts can be added.')}
        </p>}
        {state === 'loading' && <p role="status" className="muted text-sm">{t('กำลังโหลดการตั้งค่า', 'Loading alert settings')}</p>}
        {problem && <p role="alert" className="text-sm text-rose-200">{errors[problem][locale]}</p>}
        {state === 'load-error' && <button className="button" type="button" onClick={() => { setProblem(null); setState('loading'); setRetry(value => value + 1) }}>{t('ลองโหลดอีกครั้ง', 'Try loading again')}</button>}
        {testState === 'sent' && <p role="status" className="text-sm text-cyan-100">{t('ส่งข้อความทดสอบแล้ว ใช้ข้อความที่บันทึกไว้ล่าสุด (ถ้าแก้แล้วยังไม่บันทึก จะยังไม่ใช้ข้อความใหม่)', 'Test sent with the last saved message. Unsaved edits are not included.')}</p>}
        {state === 'removed' && <p role="status" className="text-sm text-cyan-100">{t('นำบัญชีออกแล้ว', 'Account removed.')}</p>}
        {state === 'saved' && <p role="status" className="text-sm text-cyan-100">{preview ? t('บันทึกแบบร่างในเบราว์เซอร์แล้ว', 'Draft saved in this browser.')
          : draft.enabled ? t('บันทึกแล้ว Prism จะโพสต์เมื่อบัญชีนี้เริ่มไลฟ์', 'Saved. Prism will post when this account goes live.')
            : t('บันทึกแล้ว แจ้งเตือนยังปิดอยู่ ติ๊ก “เปิดแจ้งเตือน” แล้วบันทึกเพื่อเริ่มใช้', 'Saved, but alerts are paused. Tick “Enable live alerts” and save to turn them on.')}</p>}
        {!preview && subscription && <p className="muted text-sm">{subscription === 'enabled'
          ? t('Twitch ยืนยันการสมัครแล้ว', 'Twitch subscription confirmed.')
          : subscription === 'webhook_callback_verification_pending'
            ? t('กำลังรอ Twitch ยืนยันการสมัคร', 'Waiting for Twitch to confirm the subscription.')
            : t('การสมัคร Twitch หยุดทำงาน ลองบันทึกการตั้งค่าอีกครั้ง', 'The Twitch subscription is inactive. Try saving the alert again.')}</p>}
      </form>
      <div className="min-w-0 space-y-2">
        <p className="flex items-center gap-2 text-xs"><SampleBadge label={t('ตัวอย่าง', 'Sample')} /><span className="muted">{t('ใช้ข้อมูลสมมติ ข้อความจริงจะใช้ชื่อและลิงก์ไลฟ์จริง', 'Uses made-up stream details. Real alerts use the live stream’s title and link.')}</span></p>
        <EmbedPreview id={`${id}-preview`} label={t('ตัวอย่างข้อความใน Discord', 'Discord message preview')} template={sample} />
      </div>
    </div>
  )
}

'use client'

import { Save } from 'lucide-react'
import { liveUrl, notificationPlatforms, parseExternalRule, platformNames, sourceId, type ExternalRule, type NotificationPlatform } from '@/lib/notifications/platforms'
import { EmbedPreview } from './embed-preview'
import { useEffect, useId, useState, type FormEvent } from 'react'
import { useLocale } from '@/components/i18n/locale-provider'
import { localize, type Locale, type Localized } from '@/lib/i18n'
import {
  isTwitchLogin, notificationTemplateLimits, notificationTemplateTokens, parseNotificationRuleInput, renderNotificationTemplate,
  type NotificationRule, type NotificationRuleInput, type NotificationTemplate,
} from '@/lib/notifications/template'

const errors = {
  unavailable: { th: 'ระบบแจ้งเตือนของเซิร์ฟเวอร์ยังไม่ได้ตั้งค่า', en: 'Live notifications have not been configured.' },
  unauthorized: { th: 'กรุณาเข้าสู่ระบบ Discord อีกครั้ง', en: 'Sign in with Discord again.' },
  forbidden: { th: 'บัญชีของคุณไม่มีสิทธิ์จัดการเซิร์ฟเวอร์นี้', en: 'Your account cannot manage this server.' },
  invalid_content_type: { th: 'รูปแบบการบันทึกไม่ถูกต้อง โปรดโหลดหน้านี้ใหม่', en: 'The submission format is invalid. Reload this page.' },
  request_too_large: { th: 'ข้อความยาวเกินกำหนด', en: 'The message is too long.' },
  invalid_request: { th: 'ตรวจข้อมูลช่องต้นทาง ID ห้อง Discord และข้อความก่อนบันทึก', en: 'Check the platform account, Discord channel ID, and message.' },
  invalid_channel: { th: 'เลือกห้องข้อความที่ Prism ส่ง Embed ได้ในเซิร์ฟเวอร์นี้', en: 'Choose a text channel in this server where Prism can send embeds.' },
  twitch_user_not_found: { th: 'ไม่พบช่อง Twitch นี้', en: 'This Twitch channel was not found.' },
  rate_limited: { th: 'รอสักครู่แล้วลองบันทึกอีกครั้ง', en: 'Wait a moment before saving again.' },
  upstream_failed: { th: 'บันทึกไม่สำเร็จ โปรดลองอีกครั้ง', en: 'Could not save the alert. Try again.' },
} satisfies Record<string, Localized>

type ErrorCode = keyof typeof errors
type MessageField = Exclude<keyof NotificationTemplate, 'color'>
type EditorState = 'loading' | 'ready' | 'saving' | 'saved' | 'load-error'

type Draft = Omit<NotificationRuleInput, 'twitchLogin'> & { source: string }

function defaultRule(guildId: string, locale: Locale, platform: NotificationPlatform): Draft {
  return {
    guildId, source: '', channelId: '', enabled: false,
    template: {
      content: localize(locale, '{streamer} เริ่มไลฟ์แล้ว', '{streamer} just went live'),
      title: '{title}',
      description: platform === 'twitch'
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
  const storageKey = platform === 'twitch' ? `prism-alert-draft:${guildId}` : `prism-alert-draft:${guildId}:${platform}`
  const [draft, setDraft] = useState(() => defaultRule(guildId, locale, platform))
  const [field, setField] = useState<MessageField>('description')
  const [state, setState] = useState<EditorState>('loading')
  const [problem, setProblem] = useState<ErrorCode | null>(null)
  const [providerReady, setProviderReady] = useState(true)
  const [subscription, setSubscription] = useState<string | null>(null)
  const [retry, setRetry] = useState(0)

  useEffect(() => {
    if (preview) {
      try {
        const value: unknown = JSON.parse(localStorage.getItem(storageKey) ?? 'null')
        const saved = platform === 'twitch' ? parseNotificationRuleInput(value) : parseExternalRule(value)
        if (saved?.guildId === guildId) {
          const { guildId, channelId, enabled, template } = saved
          setDraft({ guildId, channelId, enabled, template, source: 'source' in saved ? saved.source : saved.twitchLogin })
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
        const response = await fetch(`/api/notifications?guildId=${encodeURIComponent(guildId)}&platform=${platform}`, { cache: 'no-store', headers: { 'accept-language': locale }, signal: AbortSignal.any([controller.signal, AbortSignal.timeout(15_000)]) })
        const result = await response.json() as { rule?: NotificationRule | ExternalRule | null; code?: unknown; providerReady?: boolean }
        if (controller.signal.aborted) return
        if (!response.ok) {
          setProblem(errorCode(result.code))
          setState('load-error')
          return
        }
        setProviderReady(result.providerReady !== false)
        if (result.rule) {
          const { guildId, channelId, enabled, template } = result.rule
          setDraft({ guildId, channelId, enabled, template, source: 'source' in result.rule ? result.rule.source : result.rule.twitchLogin })
          if ('subscriptionStatus' in result.rule) setSubscription(result.rule.subscriptionStatus)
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

  function updateTemplate<K extends keyof NotificationTemplate>(key: K, value: NotificationTemplate[K]) {
    setDraft(current => ({ ...current, template: { ...current.template, [key]: value } }))
    if (state === 'saved') setState('ready')
  }

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (state === 'saving' || state === 'loading' || state === 'load-error') return
    const { source, ...settings } = draft
    const input = platform === 'twitch' ? parseNotificationRuleInput({ ...settings, twitchLogin: source.trim() })
      : parseExternalRule({ ...settings, platform, source })
    if (!input) {
      setProblem('invalid_request')
      return
    }
    setProblem(null)
    if (preview) {
      try {
        localStorage.setItem(storageKey, JSON.stringify(input))
        setState('saved')
      } catch {
        setProblem('upstream_failed')
      }
      return
    }

    setState('saving')
    try {
      const response = await fetch('/api/notifications', {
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
      if ('subscriptionStatus' in result.rule) setSubscription(result.rule.subscriptionStatus)
      setState('saved')
    } catch {
      setProblem('upstream_failed')
      setState('ready')
    }
  }

  const sampleSource = platform === 'twitch'
    ? (isTwitchLogin(draft.source.trim()) ? draft.source.trim().toLowerCase() : 'prism_live')
    : (sourceId(platform, draft.source) ?? (platform === 'youtube' ? 'UCxxxxxxxxxxxxxxxxxxxxxx' : 'prism_live'))
  const sample = renderNotificationTemplate(draft.template, {
    streamer: draft.source.trim() || 'Prism', twitchLogin: platform === 'twitch' ? sampleSource : '',
    account: sampleSource, platform: platformNames[platform],
    url: platform === 'twitch' ? `https://www.twitch.tv/${sampleSource}` : liveUrl({ platform, source: sampleSource, streamId: 'examplelive' }),
    title: t('มาเปิดเพลงและคุยกัน', 'Music and community night'), game: platform === 'twitch' ? 'Just Chatting' : '',
  })
  const sourceLabel = platform === 'youtube' ? t('ID ช่อง YouTube', 'YouTube channel ID')
    : platform === 'tiktok' ? t('ชื่อผู้ใช้ TikTok', 'TikTok username') : t('ชื่อผู้ใช้ Twitch', 'Twitch username')
  const fields = [
    { key: 'content', label: t('ข้อความเหนือการ์ด', 'Message above the embed'), rows: 2 },
    { key: 'title', label: t('หัวข้อ Embed', 'Embed title'), rows: 1 },
    { key: 'description', label: t('รายละเอียด Embed', 'Embed description'), rows: 4 },
  ] as const

  return (
    <div className="grid min-w-0 gap-4 xl:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)]">
      <form className="panel min-w-0 space-y-4" onSubmit={save}>
        <div>
          <h3 className="text-base font-semibold">{t('แก้ไขข้อความแจ้งเตือน', 'Edit notification')}</h3>
          <p className="muted mt-1 text-sm">
            {preview
              ? t('บันทึกแบบร่างในเบราว์เซอร์นี้ การทดลองนี้ไม่ส่งข้อความไป Discord', 'Drafts stay in this browser. The preview does not send a Discord message.')
              : t('กำหนดบัญชีต้นทาง ห้อง Discord และข้อความแยกสำหรับแต่ละแพลตฟอร์ม', 'Set a separate account, Discord channel, and message for each platform.')}
          </p>
        </div>
        <fieldset className="min-w-0 space-y-4 disabled:opacity-60" disabled={state === 'loading' || state === 'saving' || state === 'load-error'}>
          <div className="grid min-w-0 gap-3 sm:grid-cols-2">
            <label className="grid min-w-0 gap-1 text-sm font-medium" htmlFor={`${id}-source`}>
              {sourceLabel}
              <input className="field w-full" id={`${id}-source`} autoCapitalize="none" spellCheck={false} maxLength={25} required
                value={draft.source} onChange={event => { setDraft({ ...draft, source: event.target.value }); setState('ready') }} />
            </label>
            <label className="grid min-w-0 gap-1 text-sm font-medium" htmlFor={`${id}-channel`}>
              {t('ID ห้อง Discord', 'Discord channel ID')}
              <input className="field w-full" id={`${id}-channel`} inputMode="numeric" maxLength={20} pattern="[0-9]{17,20}" required aria-describedby={`${id}-channel-help`}
                value={draft.channelId} onChange={event => { setDraft({ ...draft, channelId: event.target.value }); setState('ready') }} />
            </label>
          </div>
          {platform === 'youtube' && <p className="muted text-xs">{t('ใช้รหัสช่องที่ขึ้นต้นด้วย UC จาก YouTube Studio', 'Use the channel ID starting with UC, available in YouTube Studio.')}</p>}
          <p id={`${id}-channel-help`} className="muted text-xs">{t('เปิดโหมดนักพัฒนาใน Discord แล้วคลิกขวาที่ห้องเพื่อคัดลอก ID', 'Enable Developer Mode in Discord, then right-click the channel to copy its ID.')}</p>
          {fields.map(({ key, label, rows }) => (
            <label key={key} htmlFor={`${id}-${key}`} className="grid min-w-0 gap-1 text-sm font-medium">
              {label}
              <textarea className="field w-full resize-y" id={`${id}-${key}`} rows={rows} maxLength={notificationTemplateLimits[key]}
                onFocus={() => setField(key)} value={draft.template[key]} onChange={event => updateTemplate(key, event.target.value)} />
            </label>
          ))}
          <div>
            <p className="muted mb-2 text-xs">{t('เพิ่มตัวแปรในช่องข้อความที่เลือกล่าสุด', 'Insert a variable into the last focused message field')}</p>
            <div className="flex flex-wrap gap-1.5">
              {notificationTemplateTokens.filter(token => platform === 'twitch' || (token !== 'twitchLogin' && token !== 'game')).map(token => (
                <button key={token} type="button" className="button min-h-9 px-2 py-1 font-mono text-xs"
                  onClick={() => updateTemplate(field, (draft.template[field] + `{${token}}`).slice(0, notificationTemplateLimits[field]))}>
                  {`{${token}}`}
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
          </div>
          <button className="button button-primary" type="submit"><Save size={16} aria-hidden="true" />
            {state === 'saving' ? t('กำลังบันทึก', 'Saving') : preview ? t('บันทึกแบบร่าง', 'Save draft') : t('บันทึกการแจ้งเตือน', 'Save alert')}
          </button>
        </fieldset>
        {!preview && !providerReady && state !== 'loading' && <p role="status" className="muted text-sm">
          {platform === 'tiktok'
            ? t('TikTok LIVE ต้องตั้งค่าตัวเชื่อมต่อที่ได้รับอนุญาตก่อนเปิดแจ้งเตือน', 'TikTok LIVE needs an authorized connector before you can enable alerts.')
            : platform === 'youtube'
              ? t('YouTube ต้องตั้งค่า Data API และงานตรวจตามเวลาก่อนเปิดแจ้งเตือน', 'YouTube needs a Data API key and a scheduled poller before you can enable alerts.')
              : t('Twitch ต้องตั้งค่า EventSub ก่อนเปิดแจ้งเตือน', 'Twitch needs EventSub configuration before you can enable alerts.')}
        </p>}
        {state === 'loading' && <p role="status" className="muted text-sm">{t('กำลังโหลดการตั้งค่า', 'Loading alert settings')}</p>}
        {problem && <p role="alert" className="text-sm text-rose-200">{errors[problem][locale]}</p>}
        {state === 'load-error' && <button className="button" type="button" onClick={() => { setProblem(null); setState('loading'); setRetry(value => value + 1) }}>{t('ลองโหลดอีกครั้ง', 'Try loading again')}</button>}
        {state === 'saved' && <p role="status" className="text-sm text-cyan-100">{preview ? t('บันทึกแบบร่างในเบราว์เซอร์แล้ว', 'Draft saved in this browser.') : t('บันทึกการตั้งค่าแล้ว', 'Alert settings saved.')}</p>}
        {!preview && subscription && <p className="muted text-sm">{subscription === 'enabled'
          ? t('Twitch ยืนยันการสมัครแล้ว', 'Twitch subscription confirmed.')
          : subscription === 'webhook_callback_verification_pending'
            ? t('กำลังรอ Twitch ยืนยันการสมัคร', 'Waiting for Twitch to confirm the subscription.')
            : t('การสมัคร Twitch หยุดทำงาน ลองบันทึกการตั้งค่าอีกครั้ง', 'The Twitch subscription is inactive. Try saving the alert again.')}</p>}
      </form>
      <EmbedPreview id={`${id}-preview`} label={t('ตัวอย่างข้อความใน Discord', 'Discord message preview')} template={sample} />
    </div>
  )
}

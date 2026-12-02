'use client'

import { BellRing, Radio, Save } from 'lucide-react'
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
  invalid_request: { th: 'ตรวจชื่อช่อง Twitch, ID ห้อง Discord และข้อความก่อนบันทึก', en: 'Check the Twitch username, Discord channel ID and message.' },
  invalid_channel: { th: 'เลือกห้องข้อความที่ Prism ส่ง Embed ได้ในเซิร์ฟเวอร์นี้', en: 'Choose a text channel in this server where Prism can send embeds.' },
  twitch_user_not_found: { th: 'ไม่พบช่อง Twitch นี้', en: 'This Twitch channel was not found.' },
  rate_limited: { th: 'รอสักครู่แล้วลองบันทึกอีกครั้ง', en: 'Wait a moment before saving again.' },
  upstream_failed: { th: 'บันทึกไม่สำเร็จ โปรดลองอีกครั้ง', en: 'Could not save the alert. Try again.' },
} satisfies Record<string, Localized>

type ErrorCode = keyof typeof errors
type MessageField = Exclude<keyof NotificationTemplate, 'color'>
type EditorState = 'loading' | 'ready' | 'saving' | 'saved' | 'load-error'

function defaultRule(guildId: string, locale: Locale): NotificationRuleInput {
  return {
    guildId, twitchLogin: '', channelId: '', enabled: false,
    template: {
      content: localize(locale, '{streamer} เริ่มไลฟ์แล้ว', '{streamer} just went live'),
      title: '{title}',
      description: localize(locale, 'หมวดเกม {game}\nดูไลฟ์ {url}', 'Category {game}\nWatch live {url}'),
      color: '#a78bfa',
    },
  }
}

function errorCode(value: unknown): ErrorCode {
  return typeof value === 'string' && Object.hasOwn(errors, value) ? value as ErrorCode : 'upstream_failed'
}

export function NotificationEditor({ guildId, preview }: { guildId: string; preview: boolean }) {
  const locale = useLocale()
  const t = (th: string, en: string) => localize(locale, th, en)
  const id = useId()
  const storageKey = `prism-alert-draft:${guildId}`
  const [draft, setDraft] = useState(() => defaultRule(guildId, locale))
  const [field, setField] = useState<MessageField>('description')
  const [state, setState] = useState<EditorState>('loading')
  const [problem, setProblem] = useState<ErrorCode | null>(null)
  const [subscription, setSubscription] = useState<string | null>(null)
  const [retry, setRetry] = useState(0)

  useEffect(() => {
    if (preview) {
      try {
        const saved = parseNotificationRuleInput(JSON.parse(localStorage.getItem(storageKey) ?? 'null'))
        if (saved?.guildId === guildId) setDraft(saved)
      } catch {
        // Drafts may be unavailable when storage is disabled.
      }
      setState('ready')
      return
    }

    const controller = new AbortController()
    async function load() {
      try {
        const response = await fetch(`/api/notifications?guildId=${encodeURIComponent(guildId)}`, { cache: 'no-store', headers: { 'accept-language': locale }, signal: controller.signal })
        const result = await response.json() as { rule?: NotificationRule | null; code?: unknown }
        if (controller.signal.aborted) return
        if (!response.ok) {
          setProblem(errorCode(result.code))
          setState('load-error')
          return
        }
        if (result.rule) {
          const { guildId, twitchLogin, channelId, enabled, template, subscriptionStatus } = result.rule
          setDraft({ guildId, twitchLogin, channelId, enabled, template })
          setSubscription(subscriptionStatus)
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
  }, [guildId, locale, preview, retry, storageKey])

  function updateTemplate<K extends keyof NotificationTemplate>(key: K, value: NotificationTemplate[K]) {
    setDraft(current => ({ ...current, template: { ...current.template, [key]: value } }))
    if (state === 'saved') setState('ready')
  }

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (state === 'saving' || state === 'loading' || state === 'load-error') return
    const input = parseNotificationRuleInput(draft)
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
      const result = await response.json() as { rule?: NotificationRule; code?: unknown }
      if (!response.ok || !result.rule) {
        setProblem(errorCode(result.code))
        setState('ready')
        return
      }
      setSubscription(result.rule.subscriptionStatus)
      setState('saved')
    } catch {
      setProblem('upstream_failed')
      setState('ready')
    }
  }

  const sampleLogin = isTwitchLogin(draft.twitchLogin.trim()) ? draft.twitchLogin.trim().toLowerCase() : 'prism_live'
  const sample = renderNotificationTemplate(draft.template, {
    streamer: sampleLogin, twitchLogin: sampleLogin, url: `https://www.twitch.tv/${sampleLogin}`,
    title: t('มาเปิดเพลงและคุยกัน', 'Music and community night'), game: 'Just Chatting',
  })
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
              : t('เลือกช่อง Twitch และห้อง Discord ที่จะรับการแจ้งเตือนเมื่อเริ่มไลฟ์', 'Choose a Twitch channel and the Discord channel that will receive live alerts.')}
          </p>
        </div>
        <fieldset className="min-w-0 space-y-4 disabled:opacity-60" disabled={state === 'loading' || state === 'saving' || state === 'load-error'}>
          <div className="grid min-w-0 gap-3 sm:grid-cols-2">
            <label className="grid min-w-0 gap-1 text-sm font-medium" htmlFor={`${id}-twitch`}>
              {t('ชื่อผู้ใช้ Twitch', 'Twitch username')}
              <input className="field w-full" id={`${id}-twitch`} autoCapitalize="none" spellCheck={false} maxLength={25} pattern="[A-Za-z0-9_]{1,25}" required
                value={draft.twitchLogin} onChange={event => { setDraft({ ...draft, twitchLogin: event.target.value }); setState('ready') }} />
            </label>
            <label className="grid min-w-0 gap-1 text-sm font-medium" htmlFor={`${id}-channel`}>
              {t('ID ห้อง Discord', 'Discord channel ID')}
              <input className="field w-full" id={`${id}-channel`} inputMode="numeric" maxLength={20} pattern="[0-9]{17,20}" required aria-describedby={`${id}-channel-help`}
                value={draft.channelId} onChange={event => { setDraft({ ...draft, channelId: event.target.value }); setState('ready') }} />
            </label>
          </div>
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
              {notificationTemplateTokens.map(token => (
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
                onChange={event => { setDraft({ ...draft, enabled: event.target.checked }); setState('ready') }} />
              {t('เปิดแจ้งเตือนเมื่อเริ่มไลฟ์', 'Enable live alerts')}
            </label>
          </div>
          <button className="button button-primary" type="submit"><Save size={16} aria-hidden="true" />
            {state === 'saving' ? t('กำลังบันทึก', 'Saving') : preview ? t('บันทึกแบบร่าง', 'Save draft') : t('บันทึกการแจ้งเตือน', 'Save alert')}
          </button>
        </fieldset>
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
      <section className="panel min-w-0 self-start" aria-labelledby={`${id}-preview`}>
        <h3 id={`${id}-preview`} className="flex items-center gap-2 font-semibold"><Radio size={17} className="text-cyan-200" aria-hidden="true" />{t('ตัวอย่างข้อความใน Discord', 'Discord message preview')}</h3>
        <div className="mt-4 rounded-xl border border-white/10 bg-[#1c1c27] p-4">
          <p className="flex items-center gap-2 text-sm font-semibold"><BellRing size={15} className="text-indigo-200" aria-hidden="true" />Prism</p>
          {sample.content && <p className="mt-2 whitespace-pre-wrap wrap-anywhere text-sm text-zinc-100">{sample.content}</p>}
          {(sample.title || sample.description) && (
            <div className="mt-3 rounded-md border-l-4 bg-[#13131b] p-3" style={{ borderLeftColor: sample.color }}>
              <p className="whitespace-pre-wrap wrap-anywhere font-semibold">{sample.title}</p>
              <p className="mt-1 whitespace-pre-wrap wrap-anywhere text-sm text-zinc-200">{sample.description}</p>
            </div>
          )}
        </div>
      </section>
    </div>
  )
}

'use client'

import { Save, Send } from 'lucide-react'
import { useEffect, useId, useRef, useState, type FormEvent } from 'react'
import { useLocale } from '@/components/i18n/locale-provider'
import { localize, type Localized } from '@/lib/i18n'
import { parseEmbedInput, parseEmbedSender, type EmbedInput } from '@/lib/embeds/template'
import { notificationTemplateLimits, type NotificationTemplate } from '@/lib/notifications/template'
import { EmbedJsonPanel } from './embed-json-panel'
import { EmbedPresets } from './embed-presets'
import { EmbedPreview } from './embed-preview'
import { ColorField } from './form-kit'
import { retryGet } from '@/lib/dashboard/retry-get'

type Channel = { id: string; name: string }
type State = 'loading' | 'load-error' | 'ready' | 'saving' | 'sending'
type Notice = { code: string; error: boolean }
type ApiResult = { code?: string; embed?: EmbedInput | null; channels?: Channel[]; messageId?: string }

const errors = {
  unavailable: { th: 'ระบบ Embed ยังไม่ได้เชื่อมต่อบนเซิร์ฟเวอร์', en: 'The Embed service has not been configured.' },
  unauthorized: { th: 'กรุณาเข้าสู่ระบบด้วย Discord อีกครั้ง', en: 'Sign in with Discord again.' },
  forbidden: { th: 'บัญชีนี้ไม่มีสิทธิ์จัดการเซิร์ฟเวอร์นี้', en: 'This account cannot manage this server.' },
  invalid_request: { th: 'กรุณาเลือกห้องและใส่ข้อความสำหรับ Embed', en: 'Choose a channel and enter a message for the embed.' },
  invalid_channel: { th: 'เลือกห้องในเซิร์ฟเวอร์นี้ที่คุณและ Prism ส่ง Embed ได้', en: 'Choose a channel in this server where you and Prism can send embeds.' },
  rate_limited: { th: 'ส่งคำขอบ่อยเกินไป โปรดรอสักครู่แล้วลองอีกครั้ง', en: 'Wait a moment before trying again.' },
  request_conflict: { th: 'คำขอไม่ตรงกับข้อความที่เคยส่ง ลองแก้ข้อความก่อนส่งใหม่', en: 'The request differs from the previous attempt. Edit the message before sending again.' },
  sending: { th: 'Prism กำลังส่งข้อความนี้ ลองตรวจห้อง Discord อีกครั้ง', en: 'Prism is sending this message. Check the Discord channel shortly.' },
  webhook_permission: { th: 'Prism ต้องมีสิทธิ์ Manage Webhooks ในห้องนี้จึงจะโพสต์ด้วยชื่อและรูปที่ตั้งเองได้', en: 'Prism needs Manage Webhooks in this channel to post with a custom name and picture.' },
  invalid_sender: { th: 'ชื่อผู้โพสต์ต้องมี 1–80 ตัวอักษร ห้ามมีคำว่า discord หรือ clyde และรูปต้องเป็นลิงก์ https', en: 'The poster name must be 1–80 characters without “discord” or “clyde”, and pictures must be https links.' },
  send_failed: { th: 'ส่งข้อความไม่สำเร็จ ตรวจสิทธิ์ของ Prism ในห้องแล้วลองอีกครั้ง', en: 'Could not send the message. Check Prism’s channel permissions and try again.' },
  send_uncertain: { th: 'ยังยืนยันผลการส่งไม่ได้ โปรดตรวจในห้อง Discord ก่อนส่งใหม่', en: 'The delivery result is unknown. Check the Discord channel before sending another message.' },
  upstream_failed: { th: 'เชื่อมต่อบริการไม่สำเร็จ โปรดลองอีกครั้ง', en: 'Could not reach the service. Try again.' },
} satisfies Record<string, Localized>

export function EmbedEditor({ guildId }: { guildId: string }) {
  const locale = useLocale()
  const t = (th: string, en: string) => localize(locale, th, en)
  const id = useId()
  const [draft, setDraft] = useState<EmbedInput>({ guildId, channelId: '', template: { content: '', title: '', description: '', color: '#a78bfa' } })
  const [state, setState] = useState<State>('loading')
  const [notice, setNotice] = useState<Notice | null>(null)
  const [message, setMessage] = useState<{ id: string; channelId: string } | null>(null)
  const [channels, setChannels] = useState<Channel[] | null>(null)
  const [retry, setRetry] = useState(0)
  const lastSend = useRef<{ payload: string; id: string } | null>(null)
  const [customSender, setCustomSender] = useState(false)
  const [sender, setSender] = useState({ name: '', avatar: '' })
  const [image, setImage] = useState('')

  useEffect(() => {
    const controller = new AbortController()
    const options = { headers: { 'accept-language': locale }, signal: controller.signal, cache: 'no-store' } as const
    const query = new URLSearchParams({ guildId })
    async function loadDraft() {
      try {
        const response = await retryGet(`/api/embeds?${query}`, options)
        const result = await response.json() as ApiResult
        if (controller.signal.aborted) return
        if (!response.ok) {
          setNotice({ code: result.code ?? 'upstream_failed', error: true })
          setState('load-error')
          return
        }
        if (result.embed) setDraft(result.embed)
        setState('ready')
      } catch {
        if (!controller.signal.aborted) {
          setNotice({ code: 'upstream_failed', error: true })
          setState('load-error')
        }
      }
    }
    async function loadChannels() {
      try {
        const response = await retryGet(`/api/embeds/channels?${query}`, options)
        if (!response.ok) return
        const result = await response.json() as ApiResult
        if (!controller.signal.aborted && Array.isArray(result.channels)) setChannels(result.channels)
      } catch {
        // Manual channel IDs remain available when the channel list cannot load.
      }
    }
    void loadDraft()
    void loadChannels()
    return () => controller.abort()
  }, [guildId, locale, retry])

  async function submit(action: 'save' | 'send') {
    if (state !== 'ready') return
    const input = parseEmbedInput(draft)
    setMessage(null)
    if (!input) {
      setNotice({ code: 'invalid_request', error: true })
      return
    }

    const chosenSender = customSender ? parseEmbedSender({ name: sender.name, avatar: sender.avatar.trim() }) : null
    const picture = image.trim()
    if (action === 'send' && (chosenSender === undefined || (picture && !/^https:\/\/\S+$/i.test(picture)))) {
      setNotice({ code: 'invalid_sender', error: true })
      return
    }
    const extras = { sender: chosenSender, image: picture }
    const payload = JSON.stringify(input)
    if (action === 'send' && lastSend.current?.payload !== payload + JSON.stringify(extras)) {
      lastSend.current = { id: crypto.randomUUID(), payload: payload + JSON.stringify(extras) }
    }
    setState(action === 'send' ? 'sending' : 'saving')
    setNotice(null)
    try {
      const response = await fetch(action === 'send' ? '/api/embeds/send' : '/api/embeds', {
        method: action === 'send' ? 'POST' : 'PUT',
        headers: { 'content-type': 'application/json', 'accept-language': locale },
        body: action === 'send' ? JSON.stringify({ ...input, ...extras, requestId: lastSend.current?.id }) : payload,
        signal: AbortSignal.timeout(15_000),
      })
      const result = await response.json() as ApiResult
      if (!response.ok) {
        setNotice({ code: result.code ?? 'upstream_failed', error: true })
        if (action === 'send' && (result.code === 'send_failed' || result.code === 'webhook_permission')) lastSend.current = null
        return
      }
      if (action === 'send' && result.messageId) {
        setMessage({ id: result.messageId, channelId: input.channelId })
        lastSend.current = null
        setNotice({ code: 'sent', error: false })
      } else if (action === 'save' && result.embed) {
        setDraft(result.embed)
        setNotice({ code: 'saved', error: false })
      } else {
        setNotice({ code: action === 'send' ? 'send_uncertain' : 'upstream_failed', error: true })
      }
    } catch {
      setNotice({ code: action === 'send' ? 'send_uncertain' : 'upstream_failed', error: true })
    } finally {
      setState('ready')
    }
  }

  function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    void submit('save')
  }

  function applyTemplate(template: NotificationTemplate) {
    setDraft(current => ({ ...current, template }))
    setNotice(null)
    setMessage(null)
  }

  const fields = [
    { key: 'content', label: t('ข้อความเหนือการ์ด', 'Message above the embed'), rows: 2 },
    { key: 'title', label: t('หัวข้อ Embed', 'Embed title'), rows: 1 },
    { key: 'description', label: t('รายละเอียด Embed', 'Embed description'), rows: 4 },
  ] as const

  const error = notice?.error
    ? (Object.hasOwn(errors, notice.code) ? errors[notice.code as keyof typeof errors] : errors.upstream_failed)[locale]
    : null

  return (
    <div className="grid min-w-0 gap-4 xl:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)]">
      <form className="panel min-w-0 space-y-4" onSubmit={save}>
        <fieldset className="min-w-0 space-y-4 disabled:opacity-60" disabled={state !== 'ready'}>
          <label className="grid min-w-0 gap-1 text-sm font-medium" htmlFor={`${id}-channel`}>
            {t('ห้องที่จะส่งข้อความ', 'Destination channel')}
            {channels ? (
              <select className="field w-full" id={`${id}-channel`} value={draft.channelId} required
                onChange={event => setDraft({ ...draft, channelId: event.target.value })}>
                <option value="">{channels.length > 0 ? t('เลือกห้อง Discord', 'Select a Discord channel') : t('ไม่มีห้องที่ส่ง Embed ได้', 'No channels can receive embeds')}</option>
                {draft.channelId && !channels.some(channel => channel.id === draft.channelId) && (
                  <option value={draft.channelId} disabled>{t('ห้องเดิมไม่พร้อมใช้งาน', 'The saved channel is unavailable')}</option>
                )}
                {channels.map(channel => <option value={channel.id} key={channel.id}>#{channel.name}</option>)}
              </select>
            ) : (
              <input className="field w-full" id={`${id}-channel`} inputMode="numeric" maxLength={20} pattern="[0-9]{17,20}" required
                placeholder={t('วาง ID ห้อง Discord', 'Paste a Discord channel ID')}
                value={draft.channelId} onChange={event => setDraft({ ...draft, channelId: event.target.value })} />
            )}
          </label>
          <EmbedPresets guildId={guildId} template={draft.template} onApply={applyTemplate} />
          <EmbedJsonPanel locale={locale} template={draft.template} onApply={applyTemplate} />
          {fields.map(({ key, label, rows }) => (
            <label key={key} htmlFor={`${id}-${key}`} className="grid min-w-0 gap-1 text-sm font-medium">
              {label}
              <textarea className="field w-full resize-y" id={`${id}-${key}`} rows={rows} maxLength={notificationTemplateLimits[key]}
                value={draft.template[key]} onChange={event => setDraft({ ...draft, template: { ...draft.template, [key]: event.target.value } })} />
            </label>
          ))}
          <ColorField label={t('สีแถบข้าง', 'Embed accent')} value={draft.template.color}
            onChange={color => setDraft({ ...draft, template: { ...draft.template, color } })} />
          <label className="grid min-w-0 gap-1 text-sm font-medium" htmlFor={`${id}-image`}>
            {t('รูปใหญ่ในกล่อง เช่น รูปสินค้า (ลิงก์ https ไม่บังคับ)', 'Large picture, such as a product photo (https link, optional)')}
            <input className="field w-full" id={`${id}-image`} type="url" maxLength={500} placeholder="https://example.com/product.png" value={image} onChange={event => setImage(event.target.value)} />
          </label>
          <fieldset className="grid gap-3 rounded-xl border border-white/10 p-3">
            <label className="flex items-start gap-2 text-sm font-medium">
              <input type="checkbox" className="mt-1" checked={customSender} onChange={event => setCustomSender(event.target.checked)} />
              <span>{t('โพสต์ด้วยชื่อและรูปที่ตั้งเอง (แบบเว็บฮุค)', 'Post with a custom name and picture (webhook)')}
                <span className="muted block text-xs font-normal">{t('ข้อความจะขึ้นชื่อร้านหรือชื่อที่ตั้งแทน Prism ต้องให้สิทธิ์ Manage Webhooks กับ Prism ในห้องนั้น', 'The post shows your shop name instead of Prism. Prism needs Manage Webhooks in that channel.')}</span></span>
            </label>
            {customSender && <>
              <label className="grid gap-1 text-sm">{t('ชื่อผู้โพสต์', 'Poster name')}
                <input className="field w-full" maxLength={80} required placeholder={t('เช่น ร้านของฉัน', 'e.g. My Shop')} value={sender.name} onChange={event => setSender({ ...sender, name: event.target.value })} />
              </label>
              <label className="grid gap-1 text-sm">{t('รูปผู้โพสต์ (ลิงก์ https ไม่บังคับ)', 'Poster picture (https link, optional)')}
                <input className="field w-full" type="url" maxLength={500} placeholder="https://example.com/logo.png" value={sender.avatar} onChange={event => setSender({ ...sender, avatar: event.target.value })} />
              </label>
            </>}
          </fieldset>
          <div className="flex flex-wrap gap-2">
            <button className="button" type="submit"><Save size={16} aria-hidden="true" />{t('บันทึกแบบร่าง', 'Save draft')}</button>
            <button className="button button-primary" type="button" onClick={() => { void submit('send') }}><Send size={16} aria-hidden="true" />{t('ส่งเข้า Discord', 'Send to Discord')}</button>
          </div>
        </fieldset>
        {state === 'loading' && <p role="status" className="muted text-sm">{t('กำลังโหลดแบบร่าง', 'Loading draft')}</p>}
        {state === 'saving' && <p role="status" className="muted text-sm">{t('กำลังบันทึก', 'Saving')}</p>}
        {state === 'sending' && <p role="status" className="muted text-sm">{t('กำลังส่งเข้า Discord', 'Sending to Discord')}</p>}
        {error && <p role="alert" className="text-sm text-rose-200">{error}</p>}
        {state === 'load-error' && <button className="button" type="button" onClick={() => { setNotice(null); setState('loading'); setRetry(value => value + 1) }}>{t('ลองโหลดอีกครั้ง', 'Try loading again')}</button>}
        {notice && !notice.error && <p role="status" className="text-sm text-cyan-100">{notice.code === 'sent' ? t('ส่งข้อความแล้ว', 'Message sent.') : t('บันทึกแบบร่างในเซิร์ฟเวอร์แล้ว', 'Draft saved to your server.')}</p>}
        {message && <a className="text-sm font-semibold text-cyan-100 underline" href={`https://discord.com/channels/${guildId}/${message.channelId}/${message.id}`} target="_blank" rel="noopener noreferrer">{t('เปิดข้อความใน Discord', 'View message in Discord')}</a>}
      </form>
      <EmbedPreview id={`${id}-preview`} label={t('ตัวอย่างข้อความใน Discord', 'Discord message preview')} template={draft.template}
        sender={customSender && sender.name.trim() ? { name: sender.name.trim(), avatar: sender.avatar.trim() } : undefined} image={image.trim()} />
    </div>
  )
}

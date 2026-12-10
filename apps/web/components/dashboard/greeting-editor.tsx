'use client'

import { ColorField } from './form-kit'
import { MessageVariablePicker } from './message-variable-picker'
import { hasEmbedVariables } from '@/lib/embeds/variables'
import { useLocale } from '@/components/i18n/locale-provider'
import Image from 'next/image'
import { useEffect, useState, type FormEvent, type ReactNode } from 'react'
import { defaultGreeting, greetingFromEmbed, greetingPayload, templateOptions, type DeliveryOutcome, type Greeting, type GreetingDelivery, type GreetingKind } from '@/lib/greetings/template'
import type { EmbedPreset } from '@/lib/embeds/presets'
import { retryGet } from '@/lib/dashboard/retry-get'

type Channel = { id: string; name: string; canEmbed: boolean }
type State = 'loading' | 'ready' | 'saving' | 'error'

const outcomeText: Record<DeliveryOutcome, [string, string]> = {
  sent: ['ส่งแล้ว', 'Sent'],
  'dm-closed': ['ข้าม: สมาชิกปิดรับ DM จากเซิร์ฟเวอร์นี้', 'Skipped: the member doesn’t accept DMs from this server'],
  'missing-access': ['ไม่ได้ส่ง: Prism มองไม่เห็นหรือโพสต์ในห้องไม่ได้ ตรวจสิทธิ์ของห้อง', 'Not sent: Prism can’t view or post in the channel. Check its channel permissions'],
  'channel-missing': ['ไม่ได้ส่ง: ห้องถูกลบไปแล้ว เลือกห้องใหม่', 'Not sent: the channel no longer exists. Choose another channel'],
  'rate-limited': ['ไม่ได้ส่ง: Discord จำกัดความถี่ Prism จะลองใหม่ 1 ครั้ง', 'Not sent: Discord rate limit. Prism retries once'],
  failed: ['ไม่ได้ส่ง: Discord ตอบกลับว่าผิดพลาด', 'Not sent: Discord returned an error'],
}

function Step({ number, title, hint, children }: { number: number; title: string; hint?: string; children: ReactNode }) {
  return <section className="min-w-0 space-y-3 rounded-xl border border-white/10 bg-white/[0.02] p-4">
    <header className="flex items-start gap-3">
      <span className="grid size-6 shrink-0 place-items-center rounded-full bg-indigo-400/20 text-xs font-semibold text-indigo-100">{number}</span>
      <div><h4 className="font-semibold leading-6">{title}</h4>{hint && <p className="muted text-xs">{hint}</p>}</div>
    </header>
    <div className="space-y-3">{children}</div>
  </section>
}

async function responseJson(response: Response) {
  const body = await response.json()
  if (!response.ok) throw new Error(body.error || 'Could not load message settings.')
  return body
}

export function GreetingEditor({ guildId, guildName, kind }: { guildId: string; guildName: string; kind: GreetingKind }) {
  const [rule, setRule] = useState<Greeting>(() => defaultGreeting(kind))
  const [channels, setChannels] = useState<Channel[]>([])
  const [state, setState] = useState<State>('loading')
  const [error, setError] = useState('')
  const [saved, setSaved] = useState(false)
  const [revision, setRevision] = useState(0)
  const [relayConfigured, setRelayConfigured] = useState(false)
  const [card, setCard] = useState<string | null>(null)
  const [cardColor, setCardColor] = useState('')
  const [delivery, setDelivery] = useState<GreetingDelivery | null>(null)
  const [presets, setPresets] = useState<EmbedPreset[]>([])
  const [imported, setImported] = useState('')
  const th = useLocale() === 'th'
  const t = (thai: string, english: string) => th ? thai : english
  const dm = kind === 'welcome-dm'
  const boost = kind === 'boost'

  useEffect(() => {
    const controller = new AbortController()
    void retryGet('/api/dashboard/greetings?guildId=' + encodeURIComponent(guildId), { cache: 'no-store', signal: controller.signal })
      .then(responseJson)
      .then((data: { rules: Greeting[]; channels: Channel[]; cards?: Partial<Record<GreetingKind, string | null>>; deliveries?: Partial<Record<GreetingKind, GreetingDelivery>>; presets?: EmbedPreset[]; relayConfigured: boolean }) => {
        if (controller.signal.aborted) return
        const loaded = data.rules.find(item => item.kind === kind) ?? defaultGreeting(kind)
        setRule(loaded)
        setCard(data.cards?.[kind] ?? null)
        setCardColor(loaded.color)
        setChannels(data.channels)
        setRelayConfigured(data.relayConfigured)
        setDelivery(data.deliveries?.[kind] ?? null)
        setPresets(data.presets ?? [])
        setState('ready')
      })
      .catch((failure: unknown) => {
        if (controller.signal.aborted) return
        setError(failure instanceof Error ? failure.message : 'Could not load message settings.')
        setState('error')
      })
    return () => controller.abort()
  }, [guildId, kind, revision])

  function update(changes: Partial<Greeting>) {
    setRule(current => ({ ...current, ...changes }))
    setSaved(false)
    setError('')
    setImported('')
  }

  function importPreset(id: string) {
    const preset = presets.find(item => item.id === id)
    if (!preset) return
    const result = greetingFromEmbed(rule, preset.template)
    update(result.rule)
    const reminder = hasEmbedVariables(preset.template)
      ? t(' ถ้ามีตัวแปรจากหน้า ประกาศ ให้ลบออกแล้วเลือกตัวแปรจากหน้านี้', ' Replace any announcement variables using the picker on this page.')
      : ''
    setImported((result.clipped
      ? t(`คัดลอก “${preset.name}” แล้ว ข้อความที่ยาวเกิน (หัวข้อ 120, ข้อความ 1,000 ตัวอักษร) ถูกตัด`, `Copied “${preset.name}”. Text over the greeting limits (title 120, message 1,000 characters) was cut.`)
      : t(`คัดลอก “${preset.name}” แล้ว แก้ที่นี่ได้เลย ประกาศเดิมไม่เปลี่ยน`, `Copied “${preset.name}”. Edit it here; changes don’t affect the saved announcement.`)) + reminder)
  }

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (state !== 'ready') return
    setState('saving')
    setError('')
    setSaved(false)
    try {
      const response = await fetch('/api/dashboard/greetings', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ guildId, changes: rule }),
      })
      const result: { rule: Greeting; card?: string | null } = await responseJson(response)
      setRule(result.rule)
      setCard(result.card ?? null)
      setCardColor(result.rule.color)
      setSaved(true)
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : 'Could not save message settings.')
    } finally { setState('ready') }
  }

  if (state === 'loading') return <p className="muted text-sm" role="status">{t('กำลังโหลด…', 'Loading message settings…')}</p>
  if (state === 'error') return <div className="space-y-3">
    <p role="alert" className="text-sm text-rose-200">{error}</p>
    <button className="button" onClick={() => { setState('loading'); setError(''); setRevision(value => value + 1) }}>{t('ลองอีกครั้ง', 'Try again')}</button>
  </div>

  const sample = greetingPayload({ ...rule, ping: false }, {
    username: 'Nina', server: guildName, count: 128, userId: '1000000000000000000',
    avatar: 'https://cdn.discordapp.com/embed/avatars/2.png',
    ...(kind === 'welcome' && { inviterId: '1000000000000000001', invites: 4 }),
  }, 'preview', !dm && rule.card ? card : null)
  const showSample = (text: string) => text.replaceAll('<@1000000000000000001>', '@Alex')
  const embed = 'embeds' in sample ? sample.embeds[0] : undefined
  const choices = channels.filter(channel => rule.format === 'text' || channel.canEmbed)
  const variables = [
    { token: 'member', label: t('สมาชิก', 'Member'), example: 'Nina' },
    { token: 'username', label: t('ชื่อที่แสดงของสมาชิก', 'Member’s display name'), example: 'Nina' },
    { token: 'server', label: t('ชื่อเซิร์ฟเวอร์', 'Server name'), example: guildName },
    { token: 'count', label: boost ? t('จำนวนบูสต์', 'Boost count') : t('จำนวนสมาชิก', 'Member count'), example: '128' },
    ...(kind === 'welcome' ? [
      { token: 'inviter', label: t('ผู้เชิญ', 'Inviter'), example: '@Alex' },
      { token: 'invites', label: t('จำนวนครั้งที่เชิญ', 'Invite count'), example: '4' },
    ] : []),
  ]
  const showCard = !dm && rule.format === 'embed' && rule.card
  const banner = !showCard && embed?.image?.url.startsWith('https://') ? embed.image.url : undefined

  return <div className="grid min-w-0 items-start gap-4 xl:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)]">
    <form onSubmit={save} className="panel min-w-0 space-y-4">
      {delivery && <p role="status" className={'text-sm ' + (delivery.outcome === 'sent' ? 'text-emerald-200' : 'text-amber-100')}>
        {t('ส่งล่าสุด', 'Last delivery')}: {outcomeText[delivery.outcome][th ? 0 : 1]} · <time dateTime={delivery.at}>{new Date(delivery.at).toLocaleString(th ? 'th-TH' : 'en')}</time>
      </p>}
      {!relayConfigured && <p className="rounded-lg border border-amber-300/25 bg-amber-300/10 p-3 text-sm text-amber-100">{t('บันทึกได้ตอนนี้ Prism จะเริ่มส่งอัตโนมัติเมื่อได้รับเหตุการณ์จาก Discord', 'You can save this message now. Automatic delivery starts once Prism reconnects to Discord events.')}</p>}
      <fieldset disabled={state === 'saving'} className="min-w-0 space-y-4 disabled:opacity-60">
        <label className="flex items-center justify-between gap-3 rounded-xl border border-white/10 p-4">
          <span><span className="block font-semibold">{t('เปิดใช้ข้อความนี้', 'Enable this message')}</span>
            <span className="muted text-xs">{t('ปิดไว้ก็ยังแก้และบันทึกได้', 'You can still edit and save while it’s off.')}</span></span>
          <input type="checkbox" className="size-5" checked={rule.enabled} onChange={event => update({ enabled: event.target.checked })} />
        </label>

        <Step number={1} title={dm ? t('ส่งทาง DM', 'Sent by DM') : t('ส่งไปที่ไหน', 'Where to post')} hint={dm ? t('Prism ส่งข้อความนี้ทาง DM ให้สมาชิกใหม่ ส่งได้หรือไม่ขึ้นกับการตั้งค่า DM ของสมาชิก', 'Prism DMs this to new members. Delivery depends on their DM settings.') : undefined}>
          {!dm && <label className="grid gap-1 text-sm">{t('ห้อง', 'Channel')}
            <select className="field w-full" value={rule.channelId} required={rule.enabled} onChange={event => update({ channelId: event.target.value })}>
              <option value="">{t('เลือกห้อง', 'Choose a channel')}</option>
              {rule.channelId && !choices.some(channel => channel.id === rule.channelId) && <option disabled value={rule.channelId}>{t('ห้องที่เลือกไว้ใช้ไม่ได้แล้ว', 'Previously selected channel is unavailable')}</option>}
              {choices.map(channel => <option key={channel.id} value={channel.id}>#{channel.name}</option>)}
            </select>
          </label>}
          {!dm && !boost && <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={rule.includeBots} onChange={event => update({ includeBots: event.target.checked })} /> {t('รวมบัญชีบอทด้วย', 'Include bot accounts')}</label>}
          {(kind === 'welcome' || boost) && <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={rule.ping} onChange={event => update({ ping: event.target.checked })} /> {t('แจ้งเตือนสมาชิกเมื่อช่องข้อความมี {member}', 'Notify the member when the Message field contains {member}')}</label>}
        </Step>

        <Step number={2} title={t('เขียนข้อความ', 'Write the message')} hint={t('เลือกแบบสำเร็จรูปแล้วแก้ต่อ หรือเขียนเองก็ได้', 'Pick a template and edit it, or write your own.')}>
          <div className="flex flex-wrap gap-2">
            {templateOptions(kind).map(({ label, title, body }) => <button type="button" key={label} className="button" onClick={() => update({ title, body })}>{label}</button>)}
            {presets.length > 0 && <select aria-label={t('คัดลอกจากประกาศที่บันทึกไว้', 'Copy from a saved announcement')} className="field" value="" onChange={event => importPreset(event.target.value)}>
              <option value="">{t('คัดลอกจากประกาศ…', 'Copy from an announcement…')}</option>
              {presets.map(preset => <option key={preset.id} value={preset.id}>{preset.name}</option>)}
            </select>}
          </div>
          {imported && <p role="status" className="text-xs text-indigo-100">{imported}</p>}
          <div className="grid grid-cols-2 gap-1 rounded-lg border border-white/10 p-1 text-sm" role="radiogroup" aria-label={t('รูปแบบ', 'Format')}>
            {(['embed', 'text'] as const).map(format => <button key={format} type="button" role="radio" aria-checked={rule.format === format}
              className={'rounded-md px-3 py-2 ' + (rule.format === format ? 'bg-white/10 font-semibold' : 'muted hover:bg-white/5')}
              onClick={() => update({ format })}>{format === 'embed' ? t('กล่องตกแต่ง (Embed)', 'Decorated box (embed)') : t('ข้อความธรรมดา', 'Plain text')}</button>)}
          </div>
          {rule.format === 'embed' && <label className="grid gap-1 text-sm">{t('หัวข้อ', 'Title')}
            <input className="field w-full" maxLength={120} value={rule.title} placeholder={t('เช่น ยินดีต้อนรับสู่ชุมชนของเรา!', 'e.g. Welcome to our community!')} onChange={event => update({ title: event.target.value })} />
          </label>}
          <label className="grid gap-1 text-sm">{t('ข้อความ', 'Message')}
            <textarea className="field w-full" rows={5} required maxLength={1000} value={rule.body} placeholder={t('เช่น ดีใจที่ได้เจอคุณ!', 'e.g. We’re glad you’re here!')} onChange={event => update({ body: event.target.value })} />
            <span aria-hidden="true" className="muted text-right text-xs">{rule.body.length}/1000</span>
          </label>
          <MessageVariablePicker
            fields={[
              { key: 'body', label: t('ข้อความ', 'Message'), value: rule.body, limit: 1000 },
              ...(rule.format === 'embed' ? [
                { key: 'title' as const, label: t('หัวข้อ', 'Title'), value: rule.title, limit: 120 },
                { key: 'footer' as const, label: t('ข้อความท้าย', 'Footer'), value: rule.footer, limit: 120 },
              ] : []),
            ]}
            variables={variables}
            initialField="body"
            onInsert={(key, value) => update({ [key]: value })}
          />
          {kind === 'welcome' && <p className="muted text-xs">{t('ตัวแปรผู้เชิญและจำนวนครั้งที่เชิญต้องเปิดการติดตามในหน้า คำเชิญ', 'Inviter and Invite count require invite tracking on the Invites page.')}</p>}
        </Step>

        {rule.format === 'embed' && <Step number={3} title={t('ตกแต่ง', 'Look')} hint={t('สีแถบข้าง รูป และข้อความท้าย', 'Side colour, pictures and footer.')}>
          <ColorField label={t('สีแถบข้าง', 'Accent colour')} value={rule.color} onChange={color => update({ color })} />
          <label className="grid gap-1 text-sm">{t('รูปแบนเนอร์ (ลิงก์ https)', 'Banner image (https link)')}
            <input className="field w-full" type="url" placeholder="https://example.com/banner.png" maxLength={500} value={rule.banner} onChange={event => update({ banner: event.target.value })} />
          </label>
          <label className="grid gap-1 text-sm">{t('ข้อความท้าย', 'Footer')}
            <input className="field w-full" maxLength={120} value={rule.footer} placeholder={t('เช่น ขอให้สนุกนะ', 'e.g. Enjoy your stay')} onChange={event => update({ footer: event.target.value })} />
          </label>
          <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={rule.avatar} onChange={event => update({ avatar: event.target.checked })} /> {t('แสดงรูปโปรไฟล์สมาชิก', 'Show member avatar')}</label>
          {!dm && !boost && <label className="flex items-start gap-2 text-sm"><input type="checkbox" className="mt-1" checked={rule.card} onChange={event => update({ card: event.target.checked })} />
            <span>{t('แนบการ์ดรูปภาพสมาชิก', 'Attach a member card image')}<span className="muted block text-xs">{t('มีรูปโปรไฟล์ ชื่อ และลำดับสมาชิก ใช้แทนรูปแบนเนอร์', 'Shows the member’s avatar, name and member number. Replaces the banner image.')}</span></span></label>}
        </Step>}

        <div className="sticky bottom-3 z-10 flex flex-wrap items-center gap-3 rounded-xl border border-white/10 bg-zinc-950/90 p-3 backdrop-blur">
          <button className="button button-primary" type="submit">{state === 'saving' ? t('กำลังบันทึก…', 'Saving…') : t('บันทึก', 'Save message')}</button>
          {error && <p role="alert" className="text-sm text-rose-200">{error}</p>}
          {saved && <p role="status" className="text-sm text-emerald-200">{t('บันทึกแล้ว', 'Saved.')}</p>}
        </div>
      </fieldset>
    </form>
    <section className="panel min-w-0 space-y-3 xl:sticky xl:top-4">
      <h3 className="flex flex-wrap items-center gap-2 font-semibold">{t('ตัวอย่าง', 'Message preview')}</h3>
      <p className="muted text-xs">{t('ใส่ค่าตัวอย่างแทนตัวแปร ยังไม่มีการโพสต์จริง', 'The preview uses sample values for variables.')}</p>
      <div className="rounded-lg bg-[#191925] p-3">
        <p className="text-sm font-semibold text-indigo-200">Prism</p>
        {embed ? <div className="mt-2 min-w-0 space-y-2 rounded border-l-4 bg-black/25 p-3" style={{ borderColor: rule.color }}>
          {embed.thumbnail && <Image src={embed.thumbnail.url} className="float-right ml-2 rounded-lg outline outline-1 -outline-offset-1 outline-white/10" unoptimized width={40} height={40} alt="" />}
          {embed.title && <p className="wrap-anywhere font-semibold">{showSample(embed.title)}</p>}
          <p className="whitespace-pre-wrap wrap-anywhere text-sm text-zinc-100">{showSample(embed.description)}</p>
          {showCard && (card ? <Image src={card} width={1100} height={380} unoptimized referrerPolicy="no-referrer" className="h-auto w-full rounded outline outline-1 -outline-offset-1 outline-white/10" alt="Member card preview" />
            : <p className="muted rounded border border-white/10 p-3 text-xs">{t('ดูตัวอย่างการ์ดไม่ได้', 'Card preview is unavailable.')}</p>)}
          {banner && <Image src={banner} width={640} height={240} unoptimized referrerPolicy="no-referrer" className="h-auto w-full rounded outline outline-1 -outline-offset-1 outline-white/10" alt="" />}
          {embed.footer && <p className="wrap-anywhere text-xs text-zinc-400">{showSample(embed.footer.text)}</p>}
        </div> : <p className="mt-2 whitespace-pre-wrap wrap-anywhere text-sm">{showSample(sample.content ?? '')}</p>}
      </div>
      {showCard && <p className="muted text-sm">The card preview uses your Discord name and avatar with a sample member number{cardColor && cardColor !== rule.color ? '. Save to see the new accent color on the card' : ''}.</p>}
    </section>
  </div>
}

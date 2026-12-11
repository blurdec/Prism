'use client'

import { useState, type FormEvent } from 'react'
import type { TicketSettings } from '@/lib/community/settings'
import { communityLimits } from '@/lib/community/settings'
import type { Transcript } from '@/lib/community/tickets'
import { localize, type Locale } from '@/lib/i18n'
import {
  LoadState, Notice, NumberField, SelectField, TextField, Toggle, channelLabel, dateFormat, errorText, roleOptions, send, useDashboardData,
  type PickerChannel, type PickerRole, type Result, ColorField } from './form-kit'

type Ticket = { id: string; ownerId: string; channelId: string | null; status: 'open' | 'claimed' | 'closed'; claimedBy: string | null; closedBy: string | null; createdAt: string; closedAt: string | null; transcript: boolean }
type Loaded = {
  settings: TicketSettings; databaseAvailable: boolean; roles: PickerRole[]; categories: PickerChannel[]; channels: PickerChannel[]
  permissions: { prism: boolean; you: boolean }; tickets: Ticket[]; total: number; status: 'active' | 'closed'; page: number
}

const endpoint = '/api/dashboard/tickets'

function TranscriptView({ transcript, onClose, locale }: { transcript: Transcript; onClose: () => void; locale: Locale }) {
  const t = (th: string, en: string) => localize(locale, th, en)
  return <section className="grid gap-3 rounded-xl border border-cyan-300/20 p-4" aria-labelledby="transcript-title">
    <div className="flex flex-wrap items-center justify-between gap-2">
      <h3 id="transcript-title" className="text-base font-semibold">{t('ทิกเก็ต', 'Ticket')} #{transcript.ticketId} · {transcript.messages.length} {t('ข้อความ', 'messages')}</h3>
      <button type="button" className="button min-h-11" onClick={onClose}>{t('ปิดบทสนทนา', 'Close transcript')}</button>
    </div>
    <p className="muted text-xs">Opened {dateFormat.format(new Date(transcript.openedAt))} by member {transcript.ownerId} · closed {dateFormat.format(new Date(transcript.closedAt))} by {transcript.closedBy}
      {transcript.truncated && ' · only the most recent 1,000 messages were kept'}</p>
    <ol className="max-h-[32rem] space-y-3 overflow-y-auto rounded-lg border border-white/10 p-3">
      {transcript.messages.length === 0 && <li className="muted text-sm">{t('ไม่พบข้อความในทิกเก็ตนี้', 'No messages were found in this ticket.')}</li>}
      {transcript.messages.map(message => <li key={message.id} className="min-w-0 text-sm">
        <p className="flex flex-wrap gap-2"><span className="font-semibold">{message.author}</span>{message.bot && <span className="muted text-xs">BOT</span>}
          <time className="muted text-xs" dateTime={message.at}>{dateFormat.format(new Date(message.at))}{message.edited && ' (edited)'}</time></p>
        {message.content && <p className="whitespace-pre-wrap break-words">{message.content}</p>}
        {message.components.map((text, index) => <p key={index} className="whitespace-pre-wrap break-words border-l-2 border-cyan-300/30 pl-2">{text}</p>)}
        {message.embeds.map((embed, index) => <div key={index} className="mt-1 rounded-md border border-white/10 p-2">
          {embed.title && <p className="font-medium">{embed.title}</p>}{embed.description && <p className="whitespace-pre-wrap break-words">{embed.description}</p>}
        </div>)}
        {message.attachments.map((file, index) => <p key={index} className="muted text-xs">Attachment: {file.name} ({Math.ceil(file.size / 1024)} KB)</p>)}
      </li>)}
    </ol>
  </section>
}

export function TicketsPanel({ guildId, view, initialStatus, locale }: {
  guildId: string; view: 'settings' | 'panels' | 'history'; initialStatus: Loaded['status']; locale: Locale
}) {
  const t = (th: string, en: string) => localize(locale, th, en)
  const [reload, setReload] = useState(0)
  const [status, setStatus] = useState(initialStatus)
  const [page, setPage] = useState(1)
  const { data, setData, error } = useDashboardData<Loaded>(`${endpoint}?guildId=${encodeURIComponent(guildId)}&status=${status}&page=${page}`, reload)
  const [draft, setDraft] = useState<TicketSettings | null>(null)
  const [panelChannel, setPanelChannel] = useState<string | null>()
  const [busy, setBusy] = useState(false)
  const [result, setResult] = useState<Result>(null)
  const [transcript, setTranscript] = useState<Transcript | null>(null)

  function refresh(status: 'active' | 'closed', page: number) {
    setData(null)
    setStatus(status)
    setPage(page)
    setTranscript(null)
    setResult(null)
    setReload(value => value + 1)
  }

  const channelId = panelChannel === undefined ? data?.settings.panelChannelId : panelChannel
  const loading = !data || data.status !== status || data.page !== page
  if (!data && view !== 'history') return <LoadState error={error} retry={() => refresh(status, page)} />
  const settings = draft ?? data?.settings
  const update = (value: Partial<TicketSettings>) => {
    if (!settings) return
    setResult(null)
    setDraft({ ...settings, ...value })
  }

  async function run(task: () => Promise<void>) {
    if (busy) return
    setBusy(true)
    setResult(null)
    try { await task() } catch (cause) { setResult({ tone: 'error', text: errorText(cause, 'Could not confirm the change. Refresh before retrying.') }) } finally { setBusy(false) }
  }

  const save = (event: FormEvent) => { event.preventDefault(); void run(async () => {
    if (!data || !settings) return
    const body = await send<{ settings: TicketSettings; notice?: string }>(endpoint, 'PATCH', guildId, { module: 'tickets', settings })
    setData({ ...data, settings: body.settings })
    setDraft(null)
    setResult(body.notice ? { tone: 'warn', text: body.notice }
      : { tone: 'ok', text: t('บันทึกแล้ว Prism ใช้การตั้งค่าใหม่ตั้งแต่ตอนนี้', 'Saved. Prism uses the new settings from now on.') })
  }) }

  const publish = () => run(async () => {
    if (!data) return
    if (!channelId) throw new Error('Choose a channel for the panel.')
    const body = await send<{ panelChannelId: string; panelMessageId: string; edited: boolean }>(endpoint, 'POST', guildId, { action: 'panel', channelId })
    setData({ ...data, settings: { ...data.settings, panelChannelId: body.panelChannelId, panelMessageId: body.panelMessageId } })
    setResult({ tone: 'ok', text: body.edited ? t('อัปเดตแผงเดิมแล้ว', 'The existing panel was updated.') : t('โพสต์แผงแล้ว', 'The panel was posted.') })
  })

  const openTranscript = (ticketId: string) => run(async () => {
    const link = await send<{ url: string }>(endpoint, 'POST', guildId, { action: 'transcript', ticketId })
    const response = await fetch(link.url, { signal: AbortSignal.timeout(15_000), cache: 'no-store' })
    const body = await response.json().catch(() => null)
    if (!response.ok) throw new Error(body?.error ?? 'Could not open the transcript.')
    setTranscript(body as Transcript)
  })

  const notes = [
    data && !data.databaseAvailable && (view === 'history'
      ? t('โหลดประวัติทิกเก็ตไม่ได้ รีเฟรชเพื่อลองใหม่', 'Ticket history is unavailable. Refresh to try again.')
      : 'The settings database is unavailable. Changes cannot be saved right now.'),
    view !== 'history' && data && !data.permissions.prism && t('Prism ต้องมีสิทธิ์ View Channels, Send Messages, Read Message History, Manage Channels และ Manage Roles เพื่อเปิดทิกเก็ต', 'Prism needs View Channels, Send Messages, Read Message History, Manage Channels and Manage Roles to open tickets.'),
  ].filter(Boolean) as string[]
  const pages = Math.max(1, Math.ceil((data?.total ?? 0) / 20))

  return <div className="min-w-0 space-y-6">
    {notes.map(note => <Notice key={note} tone="warn">{note}</Notice>)}
    {view === 'settings' && data && settings && <form onSubmit={save} className="grid max-w-2xl gap-4">
      <Toggle label={t('เปิดระบบทิกเก็ต', 'Turn on tickets')} checked={settings.enabled} onChange={enabled => update({ enabled })} hint={t('สมาชิกเปิดห้องส่วนตัวจากแผง ทีมดูแลกดรับเรื่อง แล้วสมาชิกหรือทีมดูแลปิดห้องได้', 'Members open a private channel from the panel. Staff claim it, and the member or staff close it.')} />
      <div className="grid gap-4 sm:grid-cols-2">
        <SelectField label={t('หมวดสำหรับห้องทิกเก็ต', 'Ticket category')} value={settings.categoryId} empty={t('เลือกหมวด', 'Choose a category')} onChange={categoryId => update({ categoryId })}
          options={data.categories.map(channel => ({ id: channel.id, label: channel.name }))} hint="New ticket channels are created here." />
        <SelectField label={t('ยศทีมดูแล', 'Staff role')} value={settings.staffRoleId} empty={t('เลือกยศ', 'Choose a role')} onChange={staffRoleId => update({ staffRoleId })}
          options={roleOptions(data.roles)} hint="This role can see, claim and close every ticket." />
      </div>
      <SelectField label={t('ห้องบันทึก (ไม่บังคับ)', 'Log channel (optional)')} value={settings.logChannelId} empty={t('ไม่ใช้ห้องบันทึก', 'No log channel')} onChange={logChannelId => update({ logChannelId })}
        options={data.channels.map(channel => ({ id: channel.id, label: channelLabel(channel) }))} hint="Prism posts a note here when a ticket closes." />
      <TextField label={t('หัวข้อแผง', 'Panel title')} example="Need help?" value={settings.title} max={communityLimits.ticketTitle} onChange={title => update({ title })} />
      <TextField label={t('ข้อความบนแผง', 'Panel message')} example="Press the button below to open a private ticket with our staff." value={settings.message} max={communityLimits.ticketMessage} multiline onChange={message => update({ message })} />
      <TextField label={t('ข้อความบนปุ่ม', 'Button label')} example="Open a ticket" value={settings.buttonLabel} max={communityLimits.buttonLabel} onChange={buttonLabel => update({ buttonLabel })} />
      <fieldset className="grid gap-3 rounded-lg border border-white/10 p-3">
        <legend className="px-1 text-sm font-semibold">{t('ตกแต่งแผง', 'Panel decoration')}</legend>
        <ColorField label={t('สีเน้น', 'Accent colour')} value={settings.panelColor} onChange={panelColor => update({ panelColor })} />
        <TextField label={t('ลิงก์รูปแบนเนอร์', 'Banner image URL')} example="https://example.com/ticket-banner.png" value={settings.panelImage} max={500} required={false} onChange={panelImage => update({ panelImage })} />
        <TextField label={t('ลิงก์รูปเล็ก', 'Small picture URL')} example="https://example.com/sticker.png" value={settings.panelThumbnail} max={500} required={false} onChange={panelThumbnail => update({ panelThumbnail })} />
        <TextField label={t('อีโมจิบนปุ่ม', 'Button emoji')} example="🎫 or <:ticket:123456789012345678>" value={settings.buttonEmoji} max={64} required={false} onChange={buttonEmoji => update({ buttonEmoji })} />
        <p className="muted text-xs">{t('รูปต้องเป็นลิงก์ https (เช่น คัดลอกลิงก์รูปจาก Discord) เผยแพร่แผงอีกครั้งเพื่อให้การเปลี่ยนแปลงมีผล', 'Images must be https links (for example, copy an image link from Discord). Publish the panel again to apply changes.')}</p>
      </fieldset>
      <fieldset className="grid gap-3 rounded-lg border border-white/10 p-3">
        <legend className="px-1 text-sm font-semibold">{t('สินค้า (ไม่บังคับ)', 'Products (optional)')}</legend>
        <p className="muted text-xs">{t(`เพิ่มเมนู “เลือกสินค้า” บนแผง เมื่อเลือกจะเปิดทิกเก็ตพร้อมชื่อสินค้า ราคา และรายละเอียด ทีมดูแลเห็นคำสั่งซื้อทันที สูงสุด ${communityLimits.products} รายการ`, `Adds a “choose a product” menu to the panel. Picking one opens a ticket that starts with the product, price and details, so staff see the order right away. Up to ${communityLimits.products} products.`)}</p>
        {settings.products.map((product, index) => <div key={index} className="grid gap-2 rounded-lg border border-white/10 p-3 sm:grid-cols-[1fr_8rem]">
          <TextField label={t(`สินค้า ${index + 1}`, `Product ${index + 1}`)} example="Nitro 1 month" value={product.name} max={communityLimits.productName}
            onChange={name => update({ products: settings.products.map((item, at) => at === index ? { ...item, name } : item) })} />
          <TextField label={t('ราคา', 'Price')} example="150฿" value={product.price} max={communityLimits.productPrice} required={false}
            onChange={price => update({ products: settings.products.map((item, at) => at === index ? { ...item, price } : item) })} />
          <div className="sm:col-span-2"><TextField label={t('รายละเอียด', 'Details')} example="Delivered within 10 minutes" value={product.description} max={communityLimits.productDescription} required={false}
            onChange={description => update({ products: settings.products.map((item, at) => at === index ? { ...item, description } : item) })} /></div>
          <div className="flex gap-2 sm:col-span-2">
            <button type="button" className="button" disabled={index === 0} onClick={() => update({ products: settings.products.map((item, at) => at === index - 1 ? settings.products[index]! : at === index ? settings.products[index - 1]! : item) })}>{t('เลื่อนขึ้น', 'Move up')}</button>
            <button type="button" className="button" onClick={() => update({ products: settings.products.filter((_, at) => at !== index) })}>{t('ลบ', 'Remove')}</button>
          </div>
        </div>)}
        <button type="button" className="button w-fit" disabled={settings.products.length >= communityLimits.products}
          onClick={() => update({ products: [...settings.products, { name: '', price: '', description: '' }] })}>{t('เพิ่มสินค้า', 'Add a product')}</button>
      </fieldset>
      <Toggle label={t('บันทึกบทสนทนาเมื่อปิดทิกเก็ต', 'Save a transcript when a ticket closes')} checked={settings.transcripts} onChange={transcripts => update({ transcripts, deleteOnClose: transcripts && settings.deleteOnClose })}
        hint={t('Prism เก็บไว้แบบส่วนตัว ทีมดูแลเปิดดูได้ที่ประวัติ → ปิดแล้ว ไฟล์แนบเก็บแค่ชื่อและขนาด', 'Stored privately by Prism. Staff can open it in History under Closed. Attachments keep only their name and size.')} />
      {settings.transcripts && <NumberField label={t('เก็บบทสนทนาไว้', 'Keep transcripts for')} value={settings.transcriptDays} range={communityLimits.transcriptDays} suffix={t('วัน', 'days')} onChange={transcriptDays => update({ transcriptDays })} />}
      <Toggle label={t('ลบห้องหลังบันทึกบทสนทนาแล้ว', 'Delete the channel after the transcript is saved')} checked={settings.deleteOnClose} disabled={!settings.transcripts}
        onChange={deleteOnClose => update({ deleteOnClose })} hint={t('ถ้าไม่ลบ ห้องที่ปิดแล้วจะเห็นได้เฉพาะทีมดูแล', 'Otherwise the closed channel stays visible to the staff team only.')} />
      <button type="submit" className="button button-primary min-h-11 w-fit" disabled={busy || !data.databaseAvailable}>{busy ? t('กำลังบันทึก…', 'Saving…') : t('บันทึก', 'Save')}</button>
    </form>}

    {view === 'panels' && data && <section className="grid max-w-2xl gap-3 rounded-xl border border-white/10 p-4" aria-labelledby="panel-title">
      <h3 id="panel-title" className="text-base font-semibold">{t('แผงทิกเก็ต', 'Ticket panel')}</h3>
      <p className="muted text-sm">{t(
        'ตั้งค่าข้อความ ปุ่ม หมวดและยศทีมดูแลในแท็บตั้งค่า แล้วเผยแพร่ในห้องที่สมาชิกมองเห็นได้ สมาชิกกดปุ่มเพื่อเปิดห้องส่วนตัวกับทีมดูแล',
        'Set the message, button, ticket category and staff role in Settings. Publish in a channel members can see so they can open a private ticket with staff.',
      )}</p>
      <p className="muted text-sm">{data.settings.panelMessageId && data.settings.panelChannelId
        ? t(`เผยแพร่แล้วใน #${data.channels.find(channel => channel.id === data.settings.panelChannelId)?.name ?? 'ห้องที่เข้าถึงไม่ได้'} เผยแพร่ห้องเดิมอีกครั้งจะอัปเดตแผงนั้น`, `Published in #${data.channels.find(channel => channel.id === data.settings.panelChannelId)?.name ?? 'an unavailable channel'}. Publishing to the same channel updates it.`)
        : t('ยังไม่ได้เผยแพร่', 'Not published yet.')}</p>
      <SelectField label={t('ห้อง', 'Channel')} value={channelId ?? null} empty={t('เลือกห้อง', 'Choose a channel')} onChange={setPanelChannel}
        options={data.channels.map(channel => ({ id: channel.id, label: channelLabel(channel) }))} />
      {!data.settings.enabled && <Notice tone="warn">{t('เปิดระบบทิกเก็ตในแท็บตั้งค่าก่อนเผยแพร่แผง', 'Turn on tickets in Settings before publishing a panel.')}</Notice>}
      <button type="button" className="button min-h-11 w-fit" disabled={busy || !data.databaseAvailable || !data.settings.enabled || !channelId} onClick={publish}>{t('เผยแพร่แผง', 'Publish panel')}</button>
    </section>}

    {result && <Notice tone={result.tone}>{result.text}</Notice>}
    {transcript && <TranscriptView transcript={transcript} onClose={() => setTranscript(null)} locale={locale} />}

    {view === 'history' && <section className="grid gap-3" aria-label={t('ประวัติทิกเก็ต', 'Ticket history')}>
      <p className="muted text-sm">{t(
        'เลือกปิดแล้วเพื่อดูบทสนทนาที่บันทึกไว้ ทีมดูแลใช้ /ticket transcript ในห้องทิกเก็ตที่ปิดแล้ว หรือระบุหมายเลขทิกเก็ตจากหน้านี้เมื่ออยู่ห้องอื่น',
        'Select Closed to view saved transcripts. Staff can use /ticket transcript in a closed ticket channel or enter a ticket number from this page in another channel.',
      )}</p>
      <p className="muted text-sm">{t(
        'ในทิกเก็ตที่ยังเปิดอยู่ ทีมดูแลใช้ /ticket add และ /ticket remove เพื่อจัดการสิทธิ์เข้าห้องโดยตรงของสมาชิก สิทธิ์จากยศยังมีผล',
        'In an open ticket, staff can use /ticket add and /ticket remove to manage a member’s direct access. Permissions from Discord roles still apply.',
      )}</p>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap gap-2" role="group" aria-label={t('สถานะทิกเก็ต', 'Ticket status')}>
          {(['active', 'closed'] as const).map(value => <button key={value} type="button" aria-pressed={status === value} className="button min-h-11"
            disabled={busy} onClick={() => { if (status !== value) refresh(value, 1) }}>{value === 'active' ? t('เปิดอยู่', 'Open') : t('ปิดแล้ว', 'Closed')}</button>)}
        </div>
        <button type="button" className="button min-h-11" disabled={busy} onClick={() => refresh(status, page)}>{t('รีเฟรช', 'Refresh')}</button>
      </div>
      {loading && <LoadState error={error} retry={() => refresh(status, page)} />}
      {!loading && data?.databaseAvailable && <>
        <h3 className="text-base font-semibold">{status === 'active' ? t('ทิกเก็ตที่เปิดอยู่', 'Open tickets') : t('ทิกเก็ตที่ปิดแล้ว', 'Closed tickets')} <span className="muted font-normal">({data.total})</span></h3>
        {data.tickets.length === 0 ? <p className="muted text-sm">{page > 1 ? t('ไม่มีทิกเก็ตในหน้านี้', 'No tickets on this page.')
          : status === 'active' ? t('ไม่มีทิกเก็ตที่เปิดอยู่', 'No open tickets.') : t('ยังไม่มีทิกเก็ตที่ปิดแล้ว', 'No closed tickets yet.')}</p> :
          <ul className="divide-y divide-white/10 rounded-lg border border-white/10">
            {data.tickets.map(ticket => <li key={ticket.id} className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 text-sm">
              <span className="min-w-0 break-words">#{ticket.id} · {t('สมาชิก', 'member')} {ticket.ownerId} · {ticket.status === 'claimed' ? t(`รับเรื่องโดย ${ticket.claimedBy}`, `claimed by ${ticket.claimedBy}`) : ticket.status === 'closed' ? t('ปิดแล้ว', 'closed') : t('เปิดอยู่', 'open')}
                <span className="muted block text-xs">{t('เปิดเมื่อ', 'Opened')} {dateFormat.format(new Date(ticket.createdAt))}{ticket.closedAt && ` · ${t('ปิดเมื่อ', 'closed')} ${dateFormat.format(new Date(ticket.closedAt))}`}</span></span>
              {ticket.status === 'closed' ? (ticket.transcript
                ? <button type="button" className="button min-h-11" disabled={busy} onClick={() => openTranscript(ticket.id)}>{t('ดูบทสนทนา', 'View transcript')}</button>
                : <span className="muted text-xs">{t('ไม่มีบทสนทนา', 'No transcript')}</span>)
                : ticket.channelId && <a className="button min-h-11" href={`https://discord.com/channels/${guildId}/${ticket.channelId}`} target="_blank" rel="noopener noreferrer">{t('เปิดใน Discord', 'Open in Discord')}</a>}
            </li>)}
          </ul>}
      </>}
      {(page > 1 || pages > 1) && <div className="flex flex-wrap items-center gap-2">
        <button type="button" className="button min-h-11" disabled={busy || page <= 1} onClick={() => refresh(status, page - 1)}>{t('ก่อนหน้า', 'Previous')}</button>
        <span className="muted text-sm">{t('หน้า', 'Page')} {page}{!loading && page <= pages && ` / ${pages}`}</span>
        <button type="button" className="button min-h-11" disabled={busy || loading || page >= pages} onClick={() => refresh(status, page + 1)}>{t('ถัดไป', 'Next')}</button>
      </div>}
    </section>}
  </div>
}

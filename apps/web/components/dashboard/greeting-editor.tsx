'use client'

import { SampleBadge } from './form-kit'
import Image from 'next/image'
import { useEffect, useState, type FormEvent } from 'react'
import { defaultGreeting, greetingFromEmbed, greetingPayload, templateOptions, type DeliveryOutcome, type Greeting, type GreetingDelivery, type GreetingKind } from '@/lib/greetings/template'
import type { EmbedPreset } from '@/lib/embeds/presets'
import { retryGet } from '@/lib/dashboard/retry-get'

type Channel = { id: string; name: string; canEmbed: boolean }
type State = 'loading' | 'ready' | 'saving' | 'error'

const outcomeText: Record<DeliveryOutcome, string> = {
  sent: 'Sent',
  'dm-closed': 'Skipped: the member doesn’t accept DMs from this server',
  'missing-access': 'Not sent: Prism can’t view or post in the channel. Check its channel permissions',
  'channel-missing': 'Not sent: the channel no longer exists. Choose another channel',
  'rate-limited': 'Not sent: Discord rate limit. Prism retries once',
  failed: 'Not sent: Discord returned an error',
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
    setImported(result.clipped
      ? `Copied “${preset.name}”. Text over the greeting limits (title 120, message 1,000 characters) was cut.`
      : `Copied “${preset.name}”. Edit it here; changes don’t affect the saved embed.`)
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

  if (state === 'loading') return <p className="muted text-sm" role="status">Loading message settings…</p>
  if (state === 'error') return <div className="space-y-3">
    <p role="alert" className="text-sm text-rose-200">{error}</p>
    <button className="button" onClick={() => { setState('loading'); setError(''); setRevision(value => value + 1) }}>Try again</button>
  </div>

  const sample = greetingPayload({ ...rule, ping: false }, {
    username: 'Nina', server: guildName, count: 128, userId: '1000000000000000000',
    avatar: 'https://cdn.discordapp.com/embed/avatars/2.png',
  }, 'preview', !dm && rule.card ? card : null)
  const embed = 'embeds' in sample ? sample.embeds[0] : undefined
  const choices = channels.filter(channel => rule.format === 'text' || channel.canEmbed)
  const showCard = !dm && rule.format === 'embed' && rule.card
  const banner = !showCard && embed?.image?.url.startsWith('https://') ? embed.image.url : undefined

  return <div className="grid min-w-0 items-start gap-4 xl:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)]">
    <form onSubmit={save} className="panel min-w-0 space-y-4">
      {delivery && <p role="status" className={'text-sm ' + (delivery.outcome === 'sent' ? 'text-emerald-200' : 'text-amber-100')}>
        Last delivery: {outcomeText[delivery.outcome]} · <time dateTime={delivery.at}>{new Date(delivery.at).toLocaleString()}</time>
      </p>}
      {!relayConfigured && <p className="rounded-lg border border-amber-300/25 bg-amber-300/10 p-3 text-sm text-amber-100">Settings can be saved. Automatic delivery starts when the member worker is connected.</p>}
      <fieldset disabled={state === 'saving'} className="min-w-0 space-y-4 disabled:opacity-60">
        <div className="flex flex-wrap gap-x-5 gap-y-2">
          <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={rule.enabled} onChange={event => update({ enabled: event.target.checked })} /> Enable message</label>
          {!dm && !boost && <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={rule.includeBots} onChange={event => update({ includeBots: event.target.checked })} /> Include bot accounts</label>}
        </div>
        {!dm && <label className="grid gap-1 text-sm">Destination channel
          <select className="field w-full" value={rule.channelId} required={rule.enabled} onChange={event => update({ channelId: event.target.value })}>
            <option value="">Choose a channel</option>
            {rule.channelId && !choices.some(channel => channel.id === rule.channelId) && <option disabled value={rule.channelId}>Previously selected channel is unavailable</option>}
            {choices.map(channel => <option key={channel.id} value={channel.id}>#{channel.name}</option>)}
          </select>
        </label>}
        <div>
          <p className="mb-2 text-sm">Start from a template</p>
          <div className="flex flex-wrap gap-2">
            {templateOptions(kind).map(({ label, title, body }) => <button type="button" key={label} className="button" onClick={() => update({ title, body })}>{label}</button>)}
          </div>
        </div>
        {presets.length > 0 && <label className="grid gap-1 text-sm">Copy from a saved embed
          <select className="field w-full" value="" onChange={event => importPreset(event.target.value)}>
            <option value="">Choose a saved embed</option>
            {presets.map(preset => <option key={preset.id} value={preset.id}>{preset.name}</option>)}
          </select>
          <span className="muted text-xs">Saved embeds come from the Embed editor. The title, text and color are copied into this message.</span>
        </label>}
        {imported && <p role="status" className="text-xs text-indigo-100">{imported}</p>}
        <label className="grid gap-1 text-sm">Message format
          <select className="field w-full" value={rule.format} onChange={event => update({ format: event.target.value === 'text' ? 'text' : 'embed' })}>
            <option value="text">Plain text</option><option value="embed">Embed</option>
          </select>
        </label>
        {rule.format === 'embed' && <label className="grid gap-1 text-sm">Embed title
          <input className="field w-full" maxLength={120} value={rule.title} placeholder="e.g. Welcome to {server}!" onChange={event => update({ title: event.target.value })} />
        </label>}
        <label className="grid gap-1 text-sm">Message
          <textarea className="field w-full" rows={4} required maxLength={1000} value={rule.body} placeholder="e.g. Welcome, {member}! You’re member #{count} in {server}." onChange={event => update({ body: event.target.value })} />
        </label>
        <div className="flex flex-wrap gap-2" aria-label="Message variables">
          {['member', 'username', 'server', 'count', ...(kind === 'welcome' ? ['inviter', 'invites'] : [])].map(variable => <button type="button" key={variable}
            className="rounded-lg border border-white/15 px-2 py-1 font-mono text-xs hover:border-indigo-300 disabled:opacity-50"
            disabled={rule.body.length + variable.length + 3 > 1000}
            onClick={() => update({ body: rule.body + (rule.body.endsWith(' ') || !rule.body ? '' : ' ') + '{' + variable + '}' })}>
            {'{' + variable + '}'}
          </button>)}
        </div>
        <p className="muted text-xs leading-relaxed">{'{member}'} mentions the member, {'{username}'} is their name without a mention, {'{server}'} is this server’s name and {'{count}'} is {boost ? 'the server’s boost count' : 'the member count'}.{kind === 'welcome' && <> {'{inviter}'} is who invited them and {'{invites}'} is that person’s invite count (turn on Invites to track them).</>}</p>
        {(kind === 'welcome' || boost) && <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={rule.ping} onChange={event => update({ ping: event.target.checked })} /> Notify the new member when the message includes {'{member}'}</label>}
        {rule.format === 'embed' && <div className="grid gap-3 rounded-lg border border-white/10 p-3">
          <label className="flex items-center gap-3 text-sm">Accent color
            <input type="color" value={rule.color} onChange={event => update({ color: event.target.value })} />
          </label>
          <label className="grid gap-1 text-sm">Banner image URL
            <input className="field w-full" type="url" placeholder="e.g. https://example.com/banner.png" maxLength={500} value={rule.banner} onChange={event => update({ banner: event.target.value })} />
          </label>
          <label className="grid gap-1 text-sm">Footer
            <input className="field w-full" maxLength={120} value={rule.footer} placeholder="e.g. Enjoy your stay" onChange={event => update({ footer: event.target.value })} />
          </label>
          <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={rule.avatar} onChange={event => update({ avatar: event.target.checked })} /> Show member avatar</label>
          {!dm && !boost && <label className="flex items-start gap-2 text-sm"><input type="checkbox" className="mt-1" checked={rule.card} onChange={event => update({ card: event.target.checked })} />
            <span>Attach a member card image<span className="muted block text-xs">Shows the member’s avatar, name and member number. Replaces the banner image.</span></span></label>}
        </div>}
        <button className="button button-primary" type="submit">{state === 'saving' ? 'Saving…' : 'Save message'}</button>
      </fieldset>
      {error && <p role="alert" className="text-sm text-rose-200">{error}</p>}
      {saved && <p role="status" className="text-sm text-emerald-200">Message settings saved.</p>}
    </form>
    <section className="panel min-w-0 space-y-3">
      <h3 className="flex flex-wrap items-center gap-2 font-semibold">Message preview <SampleBadge /></h3>
      <p className="muted text-xs">Variables are filled with sample values. Nothing is posted until a member joins or leaves.</p>
      <div className="rounded-lg bg-[#191925] p-3">
        <p className="text-sm font-semibold text-indigo-200">Prism</p>
        {embed ? <div className="mt-2 min-w-0 space-y-2 rounded border-l-4 bg-black/25 p-3" style={{ borderColor: rule.color }}>
          {embed.thumbnail && <Image src={embed.thumbnail.url} className="float-right ml-2 rounded-lg" unoptimized width={40} height={40} alt="" />}
          {embed.title && <p className="wrap-anywhere font-semibold">{embed.title}</p>}
          <p className="whitespace-pre-wrap wrap-anywhere text-sm text-zinc-100">{embed.description}</p>
          {showCard && (card ? <Image src={card} width={1100} height={380} unoptimized referrerPolicy="no-referrer" className="h-auto w-full rounded" alt="Member card preview" />
            : <p className="muted rounded border border-white/10 p-3 text-xs">Card preview is unavailable.</p>)}
          {banner && <Image src={banner} width={640} height={240} unoptimized referrerPolicy="no-referrer" className="h-auto w-full rounded" alt="" />}
          {embed.footer && <p className="wrap-anywhere text-xs text-zinc-400">{embed.footer.text}</p>}
        </div> : <p className="mt-2 whitespace-pre-wrap wrap-anywhere text-sm">{sample.content}</p>}
      </div>
      {showCard && <p className="muted text-sm">The card preview uses your Discord name and avatar with a sample member number{cardColor && cardColor !== rule.color ? '. Save to see the new accent color on the card' : ''}.</p>}
      {dm && <p className="muted text-sm">Delivery depends on the member’s Discord DM settings.</p>}
    </section>
  </div>
}

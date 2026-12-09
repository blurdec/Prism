'use client'

import { ImageIcon, UserRound } from 'lucide-react'
import { useEffect, useState, type FormEvent } from 'react'
import { BotNameStyleEditor, botNameDraft, botNamePreview } from './bot-name-style-editor'
import type { BotNameStyle } from '@/lib/dashboard/bot-name-style'
import { localize, type Locale } from '@/lib/i18n'
import type { BotProfileChange } from '@/lib/dashboard/bot-profile'
import { retryGet } from '@/lib/dashboard/retry-get'

type ImageField = 'avatar' | 'banner'
type Picked = { file: File; url: string; width: number; height: number; problem: string | null }

// Discord's guidance: avatars are square; profile banners are 5:2 (600 × 240 minimum). Uploads are capped at 1 MB here.
const imageRules: Record<ImageField, { label: string; size: string; ratio: number; min: [number, number] }> = {
  avatar: { label: 'Server avatar', size: 'Square, at least 128 × 128 px (512 × 512 recommended). PNG or JPEG, up to 1 MB.', ratio: 1, min: [128, 128] },
  banner: { label: 'Server banner', size: '5:2, at least 600 × 240 px (1200 × 480 recommended). PNG or JPEG, up to 1 MB.', ratio: 2.5, min: [600, 240] },
}

async function inspect(file: File, field: ImageField): Promise<Picked> {
  const url = URL.createObjectURL(file)
  const image = new Image()
  image.src = url
  await image.decode().catch(() => undefined)
  const { naturalWidth: width, naturalHeight: height } = image
  const rule = imageRules[field]
  const problem = !['image/png', 'image/jpeg'].includes(file.type) ? 'Use a PNG or JPEG image.'
    : file.size > 1024 * 1024 ? `This file is ${(file.size / 1024 / 1024).toFixed(1)} MB. Use one up to 1 MB.`
      : !width ? 'This image could not be read.'
        : width < rule.min[0] || height < rule.min[1] ? `This image is ${width} × ${height} px, smaller than ${rule.min[0]} × ${rule.min[1]}. Discord will make it blurry.`
          : Math.abs(width / height - rule.ratio) > 0.15 ? `This image is ${width} × ${height} px. Discord will crop it to ${field === 'avatar' ? 'a square' : '5:2'}.`
            : null
  return { file, url, width, height, problem }
}

type Profile = { nick: string; bio: string | null; nameStyle: BotNameStyle | null; hasAvatar: boolean; hasBanner: boolean; canChangeNickname: boolean }
const endpoint = '/api/dashboard/bot-profile'

function dataUrl(file: File) {
  return new Promise<string>((resolve, reject) => {
    const reader = new FileReader()
    reader.onerror = () => reject(new Error('Could not read the image.'))
    reader.onload = () => typeof reader.result === 'string' ? resolve(reader.result) : reject(new Error('Could not read the image.'))
    reader.readAsDataURL(file)
  })
}

export function BotProfileEditor({ guildId, locale }: { guildId: string; locale: Locale }) {
  const t = (th: string, en: string) => localize(locale, th, en)
  const [profile, setProfile] = useState<Profile | null>(null)
  const [error, setError] = useState('')
  const [status, setStatus] = useState('')
  const [busy, setBusy] = useState(false)
  const [retry, setRetry] = useState(0)
  const [nick, setNick] = useState('')
  const [bio, setBio] = useState('')
  const [nameDraft, setNameDraft] = useState(() => botNameDraft(null))
  const [picked, setPicked] = useState<Record<ImageField, Picked | null>>({ avatar: null, banner: null })

  useEffect(() => {
    const controller = new AbortController()
    retryGet(endpoint + '?' + new URLSearchParams({ guildId }), { signal: controller.signal })
      .then(async response => {
        const body = await response.json()
        if (!response.ok) throw new Error(body.error || 'Could not load the server profile.')
        if (!controller.signal.aborted) {
          setProfile(body)
          setNick(body.nick ?? '')
          setBio(body.bio ?? '')
          setNameDraft(botNameDraft(body.nameStyle ?? null))
        }
      })
      .catch(error => {
        if (!controller.signal.aborted) setError(error instanceof Error ? error.message : 'Could not load the server profile.')
      })
    return () => controller.abort()
  }, [guildId, retry])

  async function save(getChanges: () => BotProfileChange | Promise<BotProfileChange>, done: string, after?: () => void) {
    if (busy) return
    setBusy(true)
    setError('')
    setStatus('')
    try {
      const changes = await getChanges()
      const response = await fetch(endpoint, {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ guildId, changes }),
      })
      const body = await response.json()
      if (!response.ok) throw new Error(body.error || 'Discord did not update the profile.')
      setProfile(current => 'nameStyle' in changes ? body : { ...body, nameStyle: current?.nameStyle ?? body.nameStyle })
      if ('nameStyle' in changes) setNameDraft(botNameDraft(body.nameStyle))
      setStatus(done)
      after?.()
    } catch (error) {
      setError(error instanceof Error ? error.message : 'Could not update the server profile.')
    } finally {
      setBusy(false)
    }
  }

  function saveText(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!profile) return
    const changes: BotProfileChange = {}
    if (profile.canChangeNickname && nick.trim() !== profile.nick) changes.nick = nick.trim() || null
    if (bio.trim() && bio.trim() !== (profile.bio ?? '')) changes.bio = bio.trim()
    else if (!bio.trim() && profile.bio) changes.bio = null // a known bio was emptied: clear it
    if (!Object.keys(changes).length) { setError(''); setStatus('Nothing changed, so nothing was sent to Discord.'); return }
    const saved = [changes.nick !== undefined && 'nickname', changes.bio !== undefined && 'bio'].filter(Boolean).join(' and ')
    void save(() => changes, `Saved the ${saved} in Discord.`)
  }

  async function pick(field: ImageField, file: File | undefined) {
    if (picked[field]) URL.revokeObjectURL(picked[field].url)
    setPicked(current => ({ ...current, [field]: null }))
    if (file) { const next = await inspect(file, field); setPicked(current => ({ ...current, [field]: next })) }
  }

  function saveImage(event: FormEvent<HTMLFormElement>, field: ImageField) {
    event.preventDefault()
    const choice = picked[field]
    const form = event.currentTarget
    void save(async () => {
      if (!choice) throw new Error('Choose an image first.')
      if (choice.file.size > 1024 * 1024 || !['image/png', 'image/jpeg'].includes(choice.file.type)) throw new Error('Choose a PNG or JPEG image up to 1 MB.')
      return { [field]: await dataUrl(choice.file) }
    }, `Uploaded the new ${field} to Discord.`, () => { form.reset(); void pick(field, undefined) })
  }

  if (!profile && !error) return <p className="muted text-sm" role="status">Loading Prism’s profile from Discord…</p>
  const previewName = nick.trim() || 'Prism'
  return <div className="grid gap-4">
    <p className="muted max-w-3xl text-sm leading-relaxed">These settings change how Prism appears in this server only. Its global name, avatar and bio stay the same everywhere else.</p>
    {error && <div className="grid gap-2">
      <p role="alert" className="text-sm text-red-300">{error}</p>
      <button type="button" className="button min-h-11 w-fit" onClick={() => { setError(''); setRetry(value => value + 1) }}>Reload profile</button>
    </div>}
    {status && <p className="text-sm text-emerald-300" role="status">{status}</p>}
    {profile && <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,320px)]">
      <div className="grid min-w-0 gap-4">
        <BotNameStyleEditor locale={locale} name={previewName} draft={nameDraft} saved={profile.nameStyle} busy={busy} onChange={setNameDraft}
          onSave={nameStyle => void save(() => ({ nameStyle }), nameStyle
            ? t('บันทึกรูปแบบชื่อใน Discord แล้ว', 'Name style saved in Discord.')
            : t('คืนรูปแบบชื่อเริ่มต้นแล้ว', 'Restored the default name style.'))} />
        <form onSubmit={saveText} className="min-w-0 rounded-xl border border-white/10 p-4">
          <fieldset disabled={busy} className="grid min-w-0 gap-3">
            <legend className="mb-1 text-sm font-semibold">{t('ชื่อและคำแนะนำตัว', 'Name and bio')}</legend>
            <div className="grid gap-1 text-sm">
              <label htmlFor="bot-nick">{t('ชื่อเล่นในเซิร์ฟเวอร์', 'Server nickname')}</label>
              <input id="bot-nick" className="field min-h-11 w-full" value={nick} onChange={event => setNick(event.target.value)} disabled={!profile.canChangeNickname}
                maxLength={32} placeholder="e.g. Prism FM" aria-describedby="bot-nick-hint" />
              <span id="bot-nick-hint" className="muted text-xs">{profile.canChangeNickname ? 'Up to 32 characters. Leave empty to use the name “Prism”.' : 'Give Prism the Change Nickname permission in Discord to edit this.'}</span>
            </div>
            <div className="grid gap-1 text-sm">
              <span className="flex justify-between gap-2"><label htmlFor="bot-bio">{t('คำแนะนำตัว', 'Server bio')}</label><span className="muted text-xs" aria-hidden>{bio.length}/190</span></span>
              <textarea id="bot-bio" className="field w-full resize-y" rows={3} value={bio} onChange={event => setBio(event.target.value)} maxLength={190}
                placeholder="e.g. Music, live alerts and cards for our community. Type /help to start." aria-describedby="bot-bio-hint" />
              <span id="bot-bio-hint" className="muted text-xs leading-relaxed">{profile.bio === null
                ? 'Discord doesn’t send back the bio that is already set, so this box starts empty even when a bio exists. Type a new bio to replace it, or use Clear bio.'
                : 'Up to 190 characters.'}</span>
            </div>
            <div className="flex flex-wrap gap-2">
              <button type="submit" className="button button-primary min-h-11 w-fit">{busy ? t('กำลังบันทึก…', 'Saving…') : t('บันทึกชื่อและคำแนะนำตัว', 'Save nickname and bio')}</button>
              {profile.bio !== '' && <button type="button" className="button min-h-11"
                onClick={() => { if (window.confirm('Remove Prism’s server bio? The bot’s global bio will show instead.')) void save(() => ({ bio: null }), 'Cleared the server bio.', () => setBio('')) }}>Clear bio</button>}
            </div>
          </fieldset>
        </form>
        <div className="grid gap-4 sm:grid-cols-2">
          {(['avatar', 'banner'] as const).map(field => {
            const custom = field === 'avatar' ? profile.hasAvatar : profile.hasBanner
            const choice = picked[field]
            const rule = imageRules[field]
            return <form key={field} onSubmit={event => saveImage(event, field)} className="min-w-0 rounded-xl border border-white/10 p-4">
              <fieldset disabled={busy} className="grid min-w-0 gap-2">
                <legend className="mb-1 text-sm font-semibold">{rule.label}</legend>
                <p className="muted text-xs">Now: {custom ? 'a custom image for this server.' : 'Prism’s default image.'}</p>
                <label className="grid min-w-0 gap-1 text-sm" htmlFor={`bot-${field}`}>Choose an image</label>
                <input id={`bot-${field}`} name={field} className="field min-h-11 w-full min-w-0 text-xs" type="file" accept="image/png,image/jpeg"
                  aria-describedby={`bot-${field}-hint`} onChange={event => void pick(field, event.target.files?.[0])} />
                <span id={`bot-${field}-hint`} className="muted text-xs leading-relaxed">{rule.size}</span>
                {choice?.problem && <p className="text-xs text-amber-200" role="status">{choice.problem}</p>}
                <div className="flex flex-wrap gap-2">
                  <button type="submit" className="button min-h-11" disabled={!choice}>Upload {field}</button>
                  {custom && <button type="button" className="button min-h-11" onClick={() => void save(() => ({ [field]: null }), `Removed the custom ${field}. Prism’s default is back.`)}>Use default {field}</button>}
                </div>
              </fieldset>
            </form>
          })}
        </div>
      </div>
      <aside className="order-first min-w-0 lg:order-last lg:sticky lg:top-20 lg:self-start" aria-label={t('ตัวอย่างโปรไฟล์', 'Profile preview')}>
        <p className="mb-2 text-sm font-semibold">{t('ตัวอย่างโปรไฟล์', 'Profile preview')}</p>
        <div className="overflow-hidden rounded-xl border border-white/10 bg-[#111214]">
          <div className="grid aspect-[5/2] place-items-center bg-gradient-to-br from-violet-500/30 to-cyan-400/20 bg-cover bg-center"
            style={picked.banner ? { backgroundImage: `url(${JSON.stringify(picked.banner.url)})` } : undefined}>
            {!picked.banner && <span className="muted flex items-center gap-1 text-xs"><ImageIcon size={14} aria-hidden />{profile.hasBanner ? 'Current custom banner' : 'Default banner'}</span>}
          </div>
          <div className="px-4 pb-4">
            <div className="-mt-9 grid size-[72px] place-items-center overflow-hidden rounded-full border-[6px] border-[#111214] bg-violet-500/40 bg-cover bg-center"
              style={picked.avatar ? { backgroundImage: `url(${JSON.stringify(picked.avatar.url)})` } : undefined}>
              {!picked.avatar && <UserRound size={28} aria-hidden className="text-white/70" />}
            </div>
            <p className="mt-2 break-words text-lg font-semibold"><span style={botNamePreview(nameDraft)}>{previewName}</span></p>
            <p className="muted text-xs">BOT</p>
            <p className="mt-3 whitespace-pre-wrap break-words text-sm">{bio.trim() || <span className="muted">{profile.bio === null ? 'Current bio isn’t shown by Discord.' : 'No server bio. The global bio shows instead.'}</span>}</p>
          </div>
        </div>
        <p className="muted mt-2 text-xs">{t('ตัวอย่างฟอนต์และเอฟเฟกต์อาจต่างจากที่เห็นใน Discord', 'Fonts and effects are approximate in this preview.')}</p>
      </aside>
    </div>}
  </div>
}

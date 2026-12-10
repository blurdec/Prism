import { BellRing, Radio } from 'lucide-react'
import type { NotificationTemplate } from '@/lib/notifications/template'

export function EmbedPreview({ id, label, template, sender, image, empty }: {
  id: string
  label: string
  template: NotificationTemplate
  sender?: { name: string; avatar: string }
  image?: string
  empty?: string
}) {
  const picture = image && /^https:\/\/\S+$/i.test(image) ? image : ''
  const avatar = sender?.avatar && /^https:\/\/\S+$/i.test(sender.avatar) ? sender.avatar : ''
  return (
    <section className="panel min-w-0 self-start" aria-labelledby={id}>
      <h3 id={id} className="flex items-center gap-2 font-semibold"><Radio size={17} className="text-cyan-200" aria-hidden="true" />{label}</h3>
      <div className="mt-4 rounded-xl border border-white/10 bg-[#1c1c27] p-4">
        <p className="flex items-center gap-2 text-sm font-semibold">
          {/* eslint-disable-next-line @next/next/no-img-element -- any https picture the admin typed */}
          {avatar ? <img src={avatar} alt="" referrerPolicy="no-referrer" className="size-5 rounded-full object-cover outline outline-1 -outline-offset-1 outline-white/10" />
            : <BellRing size={15} className="text-indigo-200" aria-hidden="true" />}
          {sender?.name || 'Prism'}
          {sender && <span className="rounded bg-indigo-500/80 px-1 text-[10px] font-semibold uppercase leading-4">App</span>}
        </p>
        {empty && !template.content && !template.title && !template.description && !picture && <p className="muted mt-2 text-sm">{empty}</p>}
        {template.content && <p className="mt-2 whitespace-pre-wrap wrap-anywhere text-sm text-zinc-100">{template.content}</p>}
        {(template.title || template.description || picture) && (
          <div className="mt-3 space-y-2 rounded-md border-l-4 bg-[#13131b] p-3" style={{ borderLeftColor: template.color }}>
            {template.title && <p className="whitespace-pre-wrap wrap-anywhere font-semibold">{template.title}</p>}
            {template.description && <p className="whitespace-pre-wrap wrap-anywhere text-sm text-zinc-200">{template.description}</p>}
            {/* eslint-disable-next-line @next/next/no-img-element -- any https picture the admin typed */}
            {picture && <img src={picture} alt="" referrerPolicy="no-referrer" className="max-h-72 w-full rounded object-cover outline outline-1 -outline-offset-1 outline-white/10" />}
          </div>
        )}
      </div>
    </section>
  )
}

import { BellRing, Radio } from 'lucide-react'
import type { NotificationTemplate } from '@/lib/notifications/template'

export function EmbedPreview({ id, label, template }: {
  id: string
  label: string
  template: NotificationTemplate
}) {
  return (
    <section className="panel min-w-0 self-start" aria-labelledby={id}>
      <h3 id={id} className="flex items-center gap-2 font-semibold"><Radio size={17} className="text-cyan-200" aria-hidden="true" />{label}</h3>
      <div className="mt-4 rounded-xl border border-white/10 bg-[#1c1c27] p-4">
        <p className="flex items-center gap-2 text-sm font-semibold"><BellRing size={15} className="text-indigo-200" aria-hidden="true" />Prism</p>
        {template.content && <p className="mt-2 whitespace-pre-wrap wrap-anywhere text-sm text-zinc-100">{template.content}</p>}
        {(template.title || template.description) && (
          <div className="mt-3 rounded-md border-l-4 bg-[#13131b] p-3" style={{ borderLeftColor: template.color }}>
            {template.title && <p className="whitespace-pre-wrap wrap-anywhere font-semibold">{template.title}</p>}
            {template.description && <p className="whitespace-pre-wrap wrap-anywhere text-sm text-zinc-200">{template.description}</p>}
          </div>
        )}
      </div>
    </section>
  )
}

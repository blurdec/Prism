import { ArrowRight, CircleCheck, Headphones, ShieldCheck, UsersRound, Wand2, Wrench } from 'lucide-react'
import Link from '@/components/i18n/link'
import { liveAlertProviders, memberRelayConfigured } from '@/lib/dashboard/integration-status'
import { GuildSection } from './guild-details'
import styles from './dashboard.module.css'

export function QuickSetup({ serverPath }: { serverPath: string }) {
  const sources = liveAlertProviders()
  const checks = [
    { title: 'Discord account', detail: 'Your account can manage this server.', state: 'Verified', Icon: CircleCheck, ok: true },
    { title: 'Bot and channel permissions', detail: 'Check which channels Prism can post announcements and embeds to.', state: 'Check access', Icon: ShieldCheck, view: 'setup' },
    { title: 'Welcome & Goodbye', detail: 'Choose a message and destination, then verify delivery from the Member Worker.', state: memberRelayConfigured() ? 'Relay configured' : 'Worker setup needed', Icon: UsersRound, view: 'welcome' },
    { title: 'Server setup', detail: 'Create categories, channels and roles from a template after a dry run. Beta: not yet verified in a live test server.', state: 'Open Server setup', Icon: Wand2, view: 'server-setup' },
    { title: 'Discord voice', detail: 'Review DJ settings and verify Lavalink voice playback in a test channel.', state: 'Check playback', Icon: Headphones, view: 'music' },
  ]

  return (
    <GuildSection id="quick-setup" title="Setup checklist" compact description="Check permissions and integrations for this server." icon={Wrench}
      mobileSummary={<span>Member Worker: {memberRelayConfigured() ? 'relay configured' : 'setup needed'} · {sources.filter(source => source.configured).length} of {sources.length} live providers set up</span>}>
      <ul className={styles.rowList}>
        {checks.map(({ title, detail, state, Icon, view, ok }) => (
          <li key={title}>
            <div className="flex min-w-0 items-start gap-3">
              <Icon size={16} strokeWidth={1.5} absoluteStrokeWidth aria-hidden className={`mt-0.5 shrink-0 ${ok ? 'text-emerald-300' : 'text-zinc-400'}`} />
              <div className="min-w-0">
                <h3 className="text-sm font-medium">{title}</h3>
                <p className="muted mt-0.5 text-sm max-sm:hidden">{detail}</p>
              </div>
            </div>
            {view ? <Link href={`${serverPath}?view=${view}`} prefetch={false} className={`${styles.rowLink} max-sm:ps-7`}>
              {state} <ArrowRight size={14} aria-hidden />
            </Link> : <span className="text-sm text-emerald-300 max-sm:ps-7">{state}</span>}
          </li>
        ))}
      </ul>
      <section className="flex flex-wrap items-center justify-between gap-x-6 gap-y-2 border-t border-white/[.07] pt-4" aria-labelledby="setup-integrations-title">
        <div className="flex flex-wrap items-center gap-x-5 gap-y-1.5 text-sm">
          <h3 id="setup-integrations-title" className="font-medium">Live alerts</h3>
          {sources.map(source => <span key={source.name} className="flex items-center gap-2 text-zinc-300">
            <span className={styles.dot} data-tone={source.configured ? 'ok' : 'warn'} aria-hidden />{source.name}
            <span className="sr-only">{source.configured ? 'Configuration detected' : 'Setup needed'}</span>
          </span>)}
        </div>
        <div className="flex flex-wrap gap-x-5">
          <Link href={`${serverPath}?view=notifications`} prefetch={false} className={styles.rowLink}>Open live alerts <ArrowRight size={14} aria-hidden /></Link>
          <Link href={`${serverPath}?view=features`} prefetch={false} className={styles.rowLink}>Feature library <ArrowRight size={14} aria-hidden /></Link>
        </div>
      </section>
    </GuildSection>
  )
}

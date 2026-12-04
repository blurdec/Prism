import { ArrowRight, CircleCheck, Headphones, LayoutGrid, Radio, ShieldCheck, UsersRound, Wand2, Wrench } from 'lucide-react'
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
    <GuildSection id="quick-setup" title="Quick Setup" compact description="Check permissions and integrations for this server." icon={Wrench}
      mobileSummary={<span>Member Worker: {memberRelayConfigured() ? 'relay configured' : 'setup needed'} · {sources.filter(source => source.configured).length} of {sources.length} live providers set up</span>}>
      <ul className={styles.setupGrid}>
        {checks.map(({ title, detail, state, Icon, view, ok }) => (
          <li key={title} className={styles.setupCard}>
            <Icon size={19} aria-hidden className={`mt-0.5 shrink-0 ${ok ? 'text-emerald-300' : 'text-indigo-200'}`} />
            <div className="min-w-0">
              <h3 className="text-sm font-semibold">{title}</h3>
              <p className="muted mt-1 text-sm">{detail}</p>
              {view ? <Link href={`${serverPath}?view=${view}`} prefetch={false} className="inline-flex min-h-11 items-center gap-1 text-sm font-medium text-indigo-200 hover:text-white">
                {state} <ArrowRight size={14} aria-hidden />
              </Link> : <span className="mt-2 inline-block text-sm text-emerald-200">{state}</span>}
            </div>
          </li>
        ))}
      </ul>
      <section className={styles.integrationPanel} aria-labelledby="setup-integrations-title">
        <h3 id="setup-integrations-title" className="flex items-center gap-2 text-sm font-semibold"><Radio size={17} aria-hidden className="text-indigo-200" /> Live alert integrations</h3>
        <ul className="grid gap-1.5 text-sm">
          {sources.map(source => <li key={source.name} className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
            <span>{source.name}</span>
            <span className={source.configured ? 'text-cyan-100' : 'text-amber-200'}>{source.configured ? 'Configuration detected' : 'Setup needed'}</span>
          </li>)}
        </ul>
        <Link href={`${serverPath}?view=notifications`} prefetch={false} className="inline-flex min-h-11 items-center gap-1 text-sm font-medium text-indigo-200 hover:text-white">
          Open live alerts <ArrowRight size={14} aria-hidden />
        </Link>
      </section>
      <Link href={`${serverPath}?view=features`} prefetch={false} className="button min-h-11">
        <LayoutGrid size={17} aria-hidden /> Browse the feature library <ArrowRight size={16} aria-hidden />
      </Link>
    </GuildSection>
  )
}

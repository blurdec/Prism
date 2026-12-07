import { ArrowRight, CircleAlert, CircleCheck, CircleDashed, CircleHelp, CircleX, Rocket } from 'lucide-react'
import Link from '@/components/i18n/link'
import { getReadiness } from '@/lib/dashboard/readiness-server'
import type { CheckResult } from '@/lib/dashboard/needs-attention'
import { readinessSummary, type CheckState, type ModuleReadiness, type ModuleStatus } from '@/lib/dashboard/readiness'

const statusText: Record<ModuleStatus, string> = { ready: 'Ready', 'needs-setup': 'Needs setup', 'cant-check': 'Can’t check', off: 'Off' }
const statusClass: Record<ModuleStatus, string> = {
  ready: 'border-emerald-300/30 text-emerald-200',
  'needs-setup': 'border-amber-300/30 text-amber-200',
  'cant-check': 'border-white/15 text-zinc-300',
  off: 'border-white/10 text-zinc-400',
}

function CheckIcon({ state }: { state: CheckState }) {
  const common = { size: 16, 'aria-hidden': true, className: 'mt-0.5 shrink-0' } as const
  if (state === 'pass') return <CircleCheck {...common} className={common.className + ' text-emerald-300'} />
  if (state === 'fail') return <CircleX {...common} className={common.className + ' text-amber-300'} />
  if (state === 'warn') return <CircleAlert {...common} className={common.className + ' text-sky-300'} />
  return <CircleHelp {...common} className={common.className + ' text-zinc-400'} />
}
const checkWord: Record<CheckState, string> = { pass: 'Passed', fail: 'Needs fixing', warn: 'Optional', unknown: 'Can’t check' }

function ModuleRow({ module, serverPath }: { module: ModuleReadiness; serverPath: string }) {
  const failing = module.checks.filter(check => check.state !== 'pass').length
  return (
    <li className="min-w-0">
      <details open={module.status === 'needs-setup'} className="group rounded-lg border border-white/10 bg-white/[0.02]">
        <summary className="flex min-h-11 cursor-pointer list-none flex-wrap items-center gap-x-3 gap-y-1 px-3 py-2">
          <span className="min-w-0 flex-1 break-words text-sm font-semibold">{module.name}</span>
          <span className={`rounded-full border px-2 py-0.5 text-xs font-medium ${statusClass[module.status]}`}>{statusText[module.status]}</span>
          <span className="muted text-xs">{failing ? `${failing} of ${module.checks.length} to review` : module.checks.length ? `${module.checks.length} checks passed` : "Nothing to check"}</span>
        </summary>
        <div className="border-t border-white/10 px-3 py-2">
          {module.checks.length === 0 ? <p className="muted text-sm">Nothing to check for this module.</p> : (
            <ul className="grid gap-1.5">
              {module.checks.map((check, index) => (
                <li key={check.label + index} className="flex min-w-0 items-start gap-2 text-sm">
                  <CheckIcon state={check.state} />
                  <span className="min-w-0 break-words">
                    <span className="sr-only">{checkWord[check.state]}: </span>{check.label}
                    {check.fix && check.state !== 'pass' && <span className="muted block">{check.fix}</span>}
                  </span>
                </li>
              ))}
            </ul>
          )}
          <Link href={`${serverPath}?view=${module.view}`} prefetch={false}
            className="mt-2 inline-flex min-h-11 items-center gap-1 text-sm font-medium text-indigo-200 hover:text-white">
            Open {module.name} <ArrowRight size={14} aria-hidden />
          </Link>
        </div>
      </details>
    </li>
  )
}

/** Wave 4: go-live readiness for every module, from Prism’s real permissions, channels and platform setup. */
export async function ReadinessReport({ guildId, serverPath }: { guildId: string; serverPath: string }) {
  return <ReadinessView result={await getReadiness(guildId)} serverPath={serverPath} />
}

export function ReadinessView({ result, serverPath }: { result: CheckResult<ModuleReadiness[]>; serverPath: string }) {
  const heading = (
    <div>
      <h3 className="flex items-center gap-2 font-semibold"><Rocket size={16} aria-hidden className="text-indigo-200" /> Go-live readiness</h3>
      <p className="muted mt-1 text-sm">What each module needs before it works in this server: Prism’s permissions and role order, chosen channels, the Interactions endpoint, privileged intents and the Member Worker.</p>
    </div>
  )
  if (result.state !== 'ready') return (
    <div className="rounded-xl border border-indigo-300/20 bg-indigo-400/5 p-4">
      {heading}
      <p className="mt-3 flex items-center gap-2 text-sm text-amber-100" role="status"><CircleHelp size={16} aria-hidden />
        {result.state === 'unconfigured' ? 'The Discord bot connection is not configured, so readiness can’t be checked.' : 'Discord did not return this server. Verify Prism is installed, then reload.'}
      </p>
    </div>
  )
  const modules = result.value
  const summary = readinessSummary(modules)
  const active = modules.filter(module => module.status !== 'off')
  const off = modules.filter(module => module.status === 'off')
  return (
    <div className="rounded-xl border border-indigo-300/20 bg-indigo-400/5 p-4">
      {heading}
      <dl className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-4">
        {([['Ready', summary.ready, 'text-emerald-200'], ['Needs setup', summary.needsSetup, 'text-amber-200'], ['Can’t check', summary.cantCheck, 'text-zinc-300'], ['Off', summary.off, 'text-zinc-400']] as const)
          .map(([name, value, tone]) => (
            <div key={name} className="rounded-lg border border-white/10 px-3 py-2">
              <dt className="muted text-xs">{name}</dt><dd className={`text-lg font-semibold ${tone}`}>{value}</dd>
            </div>
          ))}
      </dl>
      {active.length === 0 ? (
        <p className="muted mt-3 flex items-center gap-2 text-sm"><CircleDashed size={16} aria-hidden /> No module is turned on yet. Open a module below to see what it needs before you turn it on.</p>
      ) : (
        <ul className="mt-3 grid gap-2">{active.map(module => <ModuleRow key={module.id} module={module} serverPath={serverPath} />)}</ul>
      )}
      {off.length > 0 && (
        <details className="mt-3">
          <summary className="flex min-h-11 cursor-pointer items-center text-sm font-medium text-indigo-200">Modules that are off ({off.length})</summary>
          <ul className="mt-2 grid gap-2">{off.map(module => <ModuleRow key={module.id} module={module} serverPath={serverPath} />)}</ul>
        </details>
      )}
      <p className="muted mt-3 text-xs">Checks read Discord and the settings database each time this page loads; nothing is changed. Whether the bot can read message text (needed by autoresponders) can’t be checked from here.</p>
    </div>
  )
}

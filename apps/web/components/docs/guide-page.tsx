import Link from '@/components/i18n/link'
import { guideGroups, guidePath, guides, type Guide } from '@/lib/docs'
import { readSupportInvite } from '@/lib/discord/support-invite'
import { DiscordSupportLink } from '@/components/shell/discord-support-link'
import { GuideReference } from './guide-reference'
import { DocsMenu } from './docs-menu'

/** A docs article in the concept's layout: crumb, `.dnav` topic list and an `.art` article with numbered `.steps`. */
export function GuidePage({ guide }: { guide: Guide }) {
  const index = guides.findIndex(item => item.slug === guide.slug)
  const previous = guides[index - 1]
  const next = guides[index + 1]
  const group = guideGroups.find(item => item.slugs.includes(guide.slug))
  const support = guide.slug === 'support' ? readSupportInvite() : null
  const words = guide.title.split(' ')
  const head = words.length > 1 ? words.slice(0, -1).join(' ') + ' ' : ''
  return <main className="page"><div className="wrap">
    <div className="crumb"><Link href="/">หน้าแรก</Link><span>›</span>{guide.slug === 'getting-started' ? <span>คู่มือ</span> : <><Link href="/docs">คู่มือ</Link><span>›</span><span>{guide.title}</span></>}</div>
    <div className="dgrid">
      <DocsMenu active={guide.slug} />
      <article className="art">
        <p className="m">PRISM DOCS{group ? ` // ${group.title.toUpperCase()}` : ''}</p>
        <h1>{head}<span>{words.at(-1)}</span></h1>
        <p className="lead">{guide.summary}</p>
        <ol className="steps">
          {guide.sections.map(({ title, body }, i) => (
            <li key={title} className="panel" id={`guide-step-${i + 1}`}><b>{String(i + 1).padStart(2, '0')}</b><div><h3>{title}</h3><p>{body}</p></div></li>
          ))}
        </ol>
        {guide.reference && <GuideReference entries={guide.reference} />}
        {(guide.links.length > 0 || support) && <div className="acts">
          {guide.links.map(({ label, href }, i) => <Link key={href} href={href} className={i === 0 ? 'btn pri' : 'btn'}>{label}</Link>)}
          {support && <DiscordSupportLink href={support} className="btn">Discord ช่วยเหลือ</DiscordSupportLink>}
        </div>}
        <nav aria-label="Read the next or previous guide" className="toc">
          {previous && <Link className="btn" href={guidePath(previous.slug)}>← {previous.title}</Link>}
          {next && <Link className="btn" href={guidePath(next.slug)}>{next.title} →</Link>}
        </nav>
      </article>
    </div>
  </div></main>
}

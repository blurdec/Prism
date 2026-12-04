import Link from 'next/link'
import { ArrowLeft, ArrowRight, BookOpen } from 'lucide-react'
import { guidePath, guides, type Guide } from '@/lib/docs'
import { readSupportInvite } from '@/lib/discord/support-invite'
import { DiscordSupportLink } from '@/components/shell/discord-support-link'
import { GuideReference } from './guide-reference'
import { DocsMenu } from './docs-menu'

export function GuidePage({ guide }: { guide: Guide }) {
  const index = guides.findIndex(item => item.slug === guide.slug)
  const sectionId = (index: number) => `guide-step-${index + 1}`
  const previous = guides[index - 1]
  const next = guides[index + 1]
  const support = guide.slug === 'support' ? readSupportInvite() : null
  return <main className="page-shell guide-layout">
    <DocsMenu active={guide.slug} />
    <article className="guide-article">
      <Link className="guide-label" href="/docs"><BookOpen size={16} aria-hidden /> Prism Docs</Link>
      <h1>{guide.title}</h1>
      <p className="guide-lead">{guide.summary}</p>
      {guide.sections.map(({ title, body }, index) => (
        <section key={title} id={sectionId(index)}><h2>{title}</h2><p>{body}</p></section>
      ))}
      {guide.reference && <GuideReference entries={guide.reference} />}
      <div className="guide-actions">
        {guide.links.map(({ label, href }) => <Link key={href} href={href} className="button">{label}</Link>)}
        {support && <DiscordSupportLink href={support} className="button">Support Discord</DiscordSupportLink>}
      </div>
      <nav aria-label="Read the next or previous guide" className="guide-pages">
        {previous && <Link href={guidePath(previous.slug)}><ArrowLeft size={16} aria-hidden />{previous.title}</Link>}
        {next && <Link href={guidePath(next.slug)}>{next.title}<ArrowRight size={16} aria-hidden /></Link>}
      </nav>
    </article>
    <nav className="guide-outline" aria-label="On this page">
      <p>On this page</p>
      {guide.sections.map(({ title }, index) => <a key={title} href={`#${sectionId(index)}`}>{title}</a>)}
    </nav>
  </main>
}

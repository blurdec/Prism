import Link from 'next/link'
import { getLocale, localizePath } from '@/lib/i18n'
import { siteUrl } from '@/lib/site-metadata'
import { ArrowRight, AudioLines, Layers3, ShieldCheck, Ticket, UserPlus, Sparkles } from 'lucide-react'
import { DiscordPreview } from '@/components/home/discord-preview'

const features = [
  { href: '/features/music', title: 'Music', description: 'Shared queues and sound controls.', icon: AudioLines },
  { href: '/cards', title: 'Cards', description: 'Collect, explore, and trade cards.', icon: Layers3 },
  { href: '/features/rooms', title: 'Server setup', description: 'Organize channels with templates.', icon: Sparkles },
  { href: '/features/tickets', title: 'Support', description: 'Handle requests in private channels.', icon: Ticket },
] as const

export default async function Home({ params }: { params: Promise<{ locale: string }> }) {
  const locale = await getLocale(params)
  const urlFor = (path: string) => localizePath(path, locale)
  const canonical = new URL(urlFor('/'), siteUrl).href
  const website = { '@context': 'https://schema.org', '@type': 'WebSite', name: 'Prism', url: canonical, inLanguage: locale }

  return (
    <main className="home home-minimal">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(website).replace(/</g, '\\u003c') }} />
      <section className="prism-hero page-shell" aria-labelledby="home-title">
        <div className="prism-hero-copy">
          <p className="prism-kicker"><span className="prism-kicker-mark" aria-hidden /> THE COMMUNITY SYSTEM</p>
          <h1 id="home-title">Your server.<br /><span>In a better light.</span></h1>
          <p className="prism-intro">One thoughtful space for music, collections, and the tools that bring your Discord community together.</p>
          <div className="prism-actions">
            <a href={urlFor('/invite')} className="button button-primary"><UserPlus size={17} aria-hidden /> Add to Discord</a>
            <Link href={urlFor('/commands')} className="prism-text-link">Explore features <ArrowRight size={16} aria-hidden /></Link>
          </div>
          <div className="prism-trust"><ShieldCheck size={15} aria-hidden /> No Administrator permission required</div>
        </div>
        <div className="prism-hero-art" aria-label="Prism visual identity">
          <div className="prism-art-grid" aria-hidden="true" />
          <div className="prism-orbit prism-orbit-one" aria-hidden="true" />
          <div className="prism-orbit prism-orbit-two" aria-hidden="true" />
          <div className="prism-core" aria-hidden="true"><span /><i /><b /></div>
          <div className="prism-glint prism-glint-one" aria-hidden="true" />
          <div className="prism-glint prism-glint-two" aria-hidden="true" />
          <div className="prism-float prism-float-top"><span className="prism-float-dot" /> <span><strong>COMMUNITY</strong><small>Everything in sync</small></span></div>
          <div className="prism-float prism-float-bottom"><span className="prism-float-icon"><AudioLines size={17} /></span><span><strong>MADE FOR DISCORD</strong><small>Tools that feel at home</small></span></div>
          <div className="prism-art-caption">P R I S M <span>—</span> COMMUNITY SYSTEM</div>
        </div>
      </section>

      <section className="page-shell prism-features" aria-labelledby="features-title">
        <div className="prism-section-heading">
          <div><p className="prism-kicker">BUILT FOR YOUR SERVER</p><h2 id="features-title">The essentials, connected.</h2></div>
          <Link href={urlFor('/features/music')} className="prism-text-link">All features <ArrowRight size={16} aria-hidden /></Link>
        </div>
        <div className="prism-feature-grid">
          {features.map(({ href, title, description, icon: Icon }, index) => (
            <Link href={urlFor(href)} className="prism-feature" key={href}>
              <span className="prism-feature-index">0{index + 1}</span>
              <span className="prism-feature-icon"><Icon size={21} aria-hidden /></span>
              <span className="prism-feature-title">{title}</span>
              <span className="prism-feature-description">{description}</span>
              <ArrowRight className="prism-feature-arrow" size={17} aria-hidden />
            </Link>
          ))}
        </div>
      </section>

      <section className="page-shell prism-preview-section" aria-labelledby="preview-title">
        <div className="prism-preview-copy">
          <p className="prism-kicker">A LITTLE PREVIEW</p>
          <h2 id="preview-title">Made to feel at home in Discord.</h2>
          <p>Keep the tools close to where your community already spends time.</p>
          <Link href={urlFor('/demo')} className="prism-text-link">See Prism in action <ArrowRight size={16} aria-hidden /></Link>
        </div>
        <div className="prism-discord-frame"><DiscordPreview locale={locale} /></div>
      </section>

      <section className="page-shell prism-final">
        <div className="prism-final-mark" aria-hidden><span /><i /><b /></div>
        <p className="prism-kicker">YOUR SERVER, YOUR SPACE</p>
        <h2>Bring your community together.</h2>
        <a href={urlFor('/invite')} className="button button-primary"><UserPlus size={17} aria-hidden /> Add Prism to Discord</a>
      </section>
    </main>
  )
}

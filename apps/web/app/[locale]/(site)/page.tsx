import Link from 'next/link'
import { getLocale, localize, localizePath } from '@/lib/i18n'
import { readVoteUrl } from '@/lib/discord/vote-url'
import { siteUrl } from '@/lib/site-metadata'
import { ArrowRight, Boxes, FlaskConical, Headphones, Layers3, ShieldCheck, Ticket, UserPlus } from 'lucide-react'
import { CardShowcase } from '@/components/home/card-showcase'
import { DiscordPreview } from '@/components/home/discord-preview'
import { RoomPreview, TicketPreview, MusicPreview } from '@/components/home/feature-previews'
import { PreviewBadge } from '@/components/home/preview-badge'
import { VoteLink } from '@/components/shell/vote-link'

const features = [
  { href: '/features/music', title: { th: 'ระบบเพลงและซาวด์แล็บ', en: 'Music and Sound Lab' }, description: { th: 'จัดคิวเพลงสำหรับห้องเสียง แล้วลองปรับเสียงด้วย Bassboost, Nightcore และ 8D', en: 'Build a queue for your voice channel and try Bassboost, Nightcore, and 8D filters.' }, icon: Headphones, Preview: MusicPreview },
  { href: '/cards', title: { th: 'กาชาและคลังการ์ดสะสม', en: 'Gacha and Card Codex' }, description: { th: 'สำรวจภาพการ์ดและอัตราการสุ่ม ตั้งแต่ Rare ไปจนถึง Prism Mythic แล้วลองเปิดแพ็กในเดโม', en: 'Explore card art and drop rates from Rare to Prism Mythic, then open a pack in the demo.' }, icon: Layers3, Preview: CardShowcase },
  { href: '/features/rooms', title: { th: 'จัดห้องอัตโนมัติ', en: 'Room setup' }, description: { th: 'เทียบห้องเดิมกับธีมใหม่ก่อนยืนยัน ดูได้ว่าห้องไหนจะใช้ต่อและห้องไหนจะสร้างเพิ่ม', en: 'Compare your current channels with a template to see which channels it keeps and which it adds.' }, icon: Boxes, Preview: RoomPreview },
  { href: '/features/tickets', title: { th: 'ระบบทิกเก็ตซัพพอร์ต', en: 'Support tickets' }, description: { th: 'แยกคำขอช่วยเหลือเป็นห้องส่วนตัว ให้สมาชิกคุยกับทีมดูแลและเก็บประวัติอย่างจำกัดสิทธิ์', en: 'Give members a private channel to talk to staff, with access-controlled transcripts.' }, icon: Ticket, Preview: TicketPreview },
] as const

export default async function Home({ params }: { params: Promise<{ locale: string }> }) {
  const locale = await getLocale(params)
  const urlFor = (path: string) => localizePath(path, locale)
  const voteUrl = readVoteUrl()
  const canonical = new URL(urlFor('/'), siteUrl).href
  const website = { '@context': 'https://schema.org', '@type': 'WebSite', name: 'Prism', url: canonical, inLanguage: locale }
  return (
    <main className="home">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(website).replace(/</g, '\\u003c') }} />
      <section className="home-hero page-shell" aria-labelledby="home-title">
        <div className="hero-copy">
          <h1 id="home-title">{locale === 'th'
            ? <>เพลง เกม และเครื่องมือดูแล <span>ชุมชน Discord</span> ในบอทเดียว</>
            : <>Music, games, and tools for your <span>Discord community</span></>}</h1>
          <p>{localize(locale, 'จัดห้องอัตโนมัติ ดูแลระบบทิกเก็ต เปิดเสียงคุณภาพสูง และลองสุ่มการ์ดแรร์ประจำเซิร์ฟเวอร์อย่างปลอดภัย โดยไม่ขอสิทธิ์ Administrator', 'Set up channels, manage support tickets, and try the music and trading card demos. The Prism invite requests no Administrator permission.')}</p>
          <div className="hero-actions">
            <a href={urlFor('/invite')} className="button button-primary"><UserPlus size={17} aria-hidden />{localize(locale, 'เชิญบอทเข้าเซิร์ฟเวอร์', 'Invite Prism to your server')}</a>
            <Link href={urlFor('/demo')} className="button"><FlaskConical size={16} aria-hidden />{localize(locale, 'ทดลองเล่นในหน้า Demo', 'Try the demo')}</Link>
            <VoteLink href={voteUrl} locale={locale} className="button" />
          </div>
        </div>
        <DiscordPreview locale={locale} />
      </section>

      <section className="page-shell border-t border-white/10 pt-10" aria-labelledby="features-title">
        <div className="section-title">
          <h2 id="features-title">{localize(locale, 'ฟีเจอร์ของ Prism', 'Prism features')}</h2>
          <p>{localize(locale, 'สำรวจตัวอย่างของแต่ละระบบก่อนนำไปใช้กับเซิร์ฟเวอร์ของคุณ', 'Explore a preview of each feature before setting up your server.')}</p>
        </div>
        <div className="mt-6">
          {features.map(({ href, title, description, icon: Icon, Preview }, index) => (
            <article className="home-feature" key={href}>
              <div className={index % 2 === 1 ? 'lg:order-2' : undefined}>
                <div className="mb-3 flex flex-wrap items-center gap-3">
                  <span className="feature-icon"><Icon size={20} aria-hidden /></span>
                  <PreviewBadge locale={locale} />
                </div>
                <h3 className="text-2xl font-bold sm:text-3xl">{title[locale]}</h3>
                <p className="muted mt-2 max-w-[48ch] leading-relaxed">{description[locale]}</p>
                <Link href={urlFor(href)} className="mt-3 inline-flex min-h-11 items-center gap-2 font-semibold text-cyan-100 underline-offset-4 hover:underline" aria-label={localize(locale, `ดูรายละเอียดหมวดนี้: ${title.th}`, `View feature: ${title.en}`)}>
                  {localize(locale, 'ดูรายละเอียดหมวดนี้', 'View feature')}<ArrowRight size={16} aria-hidden />
                </Link>
              </div>
              <Preview locale={locale} />
            </article>
          ))}
        </div>
      </section>

      <section className="page-shell mt-5" aria-labelledby="security-title">
        <div className="panel flex flex-wrap items-center justify-between gap-4 border-cyan-300/20">
          <h2 id="security-title" className="flex items-center gap-3 font-semibold">
            <ShieldCheck size={23} className="shrink-0 text-cyan-200" aria-hidden />
            <span>{localize(locale, 'ไม่ขอสิทธิ์ Administrator', 'No Administrator permission requested')}<span className="text-cyan-300" aria-hidden> · </span><wbr />{localize(locale, 'ปรับสิทธิ์แยกตามโมดูลได้', 'Configure permissions per feature')}</span>
          </h2>
          <Link href={urlFor('/faq#bot-permissions')} className="button">{localize(locale, 'ดูสิทธิ์ที่บอทขอ', 'Review permissions')}<ArrowRight size={16} aria-hidden /></Link>
        </div>
      </section>

      <section className="page-shell mt-10" aria-labelledby="start-title">
        <div className="panel home-final-cta flex flex-wrap items-center justify-between gap-4">
          <h2 id="start-title" className="text-2xl font-bold">{localize(locale, 'เพิ่ม Prism ในเซิร์ฟเวอร์ของคุณ', 'Add Prism to your server')}</h2>
          <div className="hero-actions">
            <a className="button button-primary" href={urlFor('/invite')}><UserPlus size={17} aria-hidden />{localize(locale, 'เชิญบอทเข้าเซิร์ฟเวอร์', 'Invite Prism to your server')}</a>
            <VoteLink href={voteUrl} locale={locale} className="button" />
          </div>
        </div>
      </section>
    </main>
  )
}

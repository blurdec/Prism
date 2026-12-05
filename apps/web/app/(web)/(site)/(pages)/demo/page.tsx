import { DemoTabs } from '@/components/demo/tabs'
import { PreviewBadge } from '@/components/home/preview-badge'
import { getLocale } from '@/lib/site-locale'
import { pageMetadata } from '@/lib/site-metadata'

export async function generateMetadata() {
  return pageMetadata({
    title: 'Interactive Demo',
    description: 'Try the Prism music player, card games, and Discord channel setup in your browser.',
    path: '/demo',
  })
}

export default async function DemoPage({ searchParams }: { searchParams: Promise<{ tab?: string | string[] }> }) {
  const { tab } = await searchParams
  const initialTab = tab === 'economy' || tab === 'rooms' ? tab : 'music'
  return (
    <main className="page-shell pb-16">
      <header className="page-head">
        <div className="eyebrow"><PreviewBadge locale={await getLocale()} /></div>
        <h1>Try Prism</h1>
        <p>Try playback controls, play card games, or preview channel layouts with sample data. No Discord sign-in required.</p>
      </header>
      <DemoTabs key={initialTab} initialTab={initialTab} />
    </main>
  )
}

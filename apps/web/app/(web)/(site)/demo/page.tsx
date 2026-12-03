import { DemoTabs } from '@/components/demo/tabs'
import { PreviewBadge } from '@/components/home/preview-badge'
import { getLocale } from '@/lib/i18n'
import { pageMetadata } from '@/lib/site-metadata'

export function generateMetadata() {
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
    <main className="page-shell py-10 sm:py-14">
      <header className="max-w-3xl">
        <div className="flex flex-wrap items-center gap-3">
          <h1 className="text-4xl font-bold tracking-tight sm:text-5xl">Try Prism</h1>
          <PreviewBadge locale={getLocale()} />
        </div>
        <p className="muted mt-4">Try playback controls, play card games, or preview channel layouts with sample data. No Discord sign-in required.</p>
      </header>
      <DemoTabs key={initialTab} initialTab={initialTab} />
    </main>
  )
}

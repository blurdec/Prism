import { GuidePage } from '@/components/docs/guide-page'
import { guides } from '@/lib/docs'
import { pageMetadata } from '@/lib/site-metadata'

const guide = guides[0]
export const metadata = pageMetadata({ title: 'Prism Docs', description: guide.summary, path: '/docs' })

export default function DocsPage() {
  return <GuidePage guide={guide} />
}

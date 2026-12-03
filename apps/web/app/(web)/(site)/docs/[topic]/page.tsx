import { notFound } from 'next/navigation'
import { GuidePage } from '@/components/docs/guide-page'
import { guidePath, guides } from '@/lib/docs'
import { pageMetadata } from '@/lib/site-metadata'

type Props = { params: Promise<{ topic: string }> }
const topics = guides.filter(guide => guide.slug !== 'getting-started')

export function generateStaticParams() {
  return topics.map(guide => ({ topic: guide.slug }))
}

export async function generateMetadata({ params }: Props) {
  const { topic } = await params
  const guide = topics.find(item => item.slug === topic)
  if (!guide) notFound()
  return pageMetadata({ title: guide.title, description: guide.summary, path: guidePath(topic) })
}

export default async function TopicPage({ params }: Props) {
  const { topic } = await params
  const guide = topics.find(item => item.slug === topic)
  if (!guide) notFound()
  return <GuidePage guide={guide} />
}

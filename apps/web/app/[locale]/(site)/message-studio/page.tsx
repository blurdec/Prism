import { notFound } from 'next/navigation'
import { EmbedStudio } from '@/components/embed-studio'
import { pageMetadata } from '@/lib/site-metadata'

export async function generateMetadata() {
  return pageMetadata({
    title: 'Prism Message Studio',
    description: 'Private preview of the Prism Discord message builder.',
    path: '/message-studio',
    index: false,
  })
}

export default function MessageStudioPage() {
  if (process.env.PRISM_MESSAGE_STUDIO_ENABLED !== 'true') notFound()
  return <EmbedStudio />
}

import { EmbedStudio } from '@/components/embed-studio'
import { pageMetadata } from '@/lib/site-metadata'

export const metadata = {
  robots: { index: false, follow: false },
}

export async function generateMetadata() {
  return pageMetadata({
    title: 'Prism Message Studio',
    description: 'Private preview of the Prism Discord message builder.',
    path: '/message-studio',
    index: false,
  })
}

export default function MessageStudioPage() {
  return <EmbedStudio />
}

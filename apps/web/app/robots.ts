import type { MetadataRoute } from 'next'
import { siteUrl } from '@/lib/site-metadata'

const blockedAiAgents = [
  'GPTBot',
  'OAI-SearchBot',
  'ChatGPT-User',
  'ClaudeBot',
  'Claude-SearchBot',
  'Claude-User',
  'PerplexityBot',
  'Perplexity-User',
  'Google-Extended',
  'Bytespider',
  'Meta-ExternalAgent',
  'Amazonbot',
  'Applebot-Extended',
  'cohere-ai',
  'Diffbot',
  'ImagesiftBot',
]

export default function robots(): MetadataRoute.Robots {
  return {
    rules: [
      {
        userAgent: blockedAiAgents,
        disallow: '/',
      },
      {
        userAgent: '*',
        allow: '/',
        disallow: ['/api/', '/invite'],
      },
    ],
    sitemap: new URL('/sitemap.xml', siteUrl).href,
  }
}

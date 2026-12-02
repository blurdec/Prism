import type { NextConfig } from 'next'
import { publicPages } from './lib/i18n'

const unprefixedPages = [...publicPages, '/dashboard', '/dashboard/:guildId', '/invite/setup']

const config: NextConfig = {
  poweredByHeader: false,
  experimental: { globalNotFound: true },
  async redirects() {
    return [
      { source: '/demo', destination: '/en', permanent: true },
      { source: '/th', destination: '/en', permanent: true },
      { source: '/th/:path*', destination: '/en/:path*', permanent: true },
      ...unprefixedPages.map((source) => ({
        source,
        destination: source === '/' ? '/en' : '/en' + source,
        permanent: true,
      })),
    ]
  },
  async headers() {
    return [{
      source: '/:path*',
      headers: [
        { key: 'Content-Security-Policy', value: "frame-ancestors 'none'; object-src 'none'; base-uri 'self'; form-action 'self' mailto:" },
        { key: 'Strict-Transport-Security', value: 'max-age=15552000' },
        { key: 'X-Content-Type-Options', value: 'nosniff' },
        { key: 'X-Frame-Options', value: 'DENY' },
        { key: 'X-Permitted-Cross-Domain-Policies', value: 'none' },
        { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
        { key: 'Permissions-Policy', value: 'camera=(), microphone=(), geolocation=()' },
      ],
    }]
  },
}

export default config

import type { NextConfig } from 'next'
import { publicPages } from './lib/i18n'

const publicThaiRoutes = [...publicPages, '/dashboard', '/dashboard/:guildId', '/invite/setup']

const config: NextConfig = {
  poweredByHeader: false,
  experimental: { globalNotFound: true },
  async redirects() {
    return [
      { source: '/th', destination: '/', permanent: true },
      { source: '/th/:path*', destination: '/:path*', permanent: true },
    ]
  },
  async rewrites() {
    return publicThaiRoutes.map((source) => ({
      source,
      destination: source === '/' ? '/th' : '/th' + source,
    }))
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

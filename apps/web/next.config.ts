import type { NextConfig } from 'next'

const config: NextConfig = {
  poweredByHeader: false,
  skipTrailingSlashRedirect: true,
  experimental: { globalNotFound: true },
  async redirects() {
    return [
      { source: '/demo', destination: '/', statusCode: 301 },
      { source: '/premium', destination: '/plans', statusCode: 301 },
      ...['en', 'th'].flatMap(locale => [
        { source: `/${locale}/demo`, destination: '/', statusCode: 301 },
        { source: `/${locale}/premium`, destination: '/plans', statusCode: 301 },
        { source: `/${locale}`, destination: '/', statusCode: 301 },
        { source: `/${locale}/:path+`, destination: '/:path*', statusCode: 301 },
      ]),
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

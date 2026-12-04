import { readFile } from 'node:fs/promises'
import { join } from 'node:path'
import { ImageResponse } from 'next/og'
import type { NextRequest } from 'next/server'
import { readCard } from '@/lib/greetings/card'

export const runtime = 'nodejs'

const fontDirectory = join(process.cwd(), 'node_modules/@fontsource/ibm-plex-sans-thai/files')
let fonts: Promise<{ name: string; data: Buffer; weight: 400 | 700; style: 'normal' }[]> | undefined
const loadFonts = () => fonts ??= Promise.all(([['latin', 400], ['latin', 700], ['thai', 400], ['thai', 700]] as const).map(async ([subset, weight]) => ({
  // One family per subset: the renderer keeps a single font per family and weight.
  name: subset === 'thai' ? 'Prism Card Thai' : 'Prism Card', weight, style: 'normal' as const,
  data: await readFile(join(fontDirectory, `ibm-plex-sans-thai-${subset}-${weight}-normal.woff`)),
})))

const spectrum = 'linear-gradient(90deg, #fb7185, #fbbf24, #34d399, #38bdf8, #a78bfa)'

// Renders a signed welcome or goodbye card. Unsigned or altered URLs get 404 and nothing is rendered.
export async function GET(request: NextRequest) {
  const secret = process.env.DASHBOARD_SESSION_SECRET
  const card = secret ? readCard(request.nextUrl.searchParams, secret) : null
  if (!card) return new Response('Not found', { status: 404, headers: { 'Cache-Control': 'no-store' } })
  const welcome = card.kind === 'welcome'
  const length = [...card.username].length
  const size = length > 24 ? 44 : length > 16 ? 56 : 72
  const image = new ImageResponse(
    <div style={{ display: 'flex', width: '100%', height: '100%', backgroundColor: '#0b0b14', backgroundImage: `radial-gradient(circle at 88% 22%, ${card.color}59 0%, ${card.color}00 42%)`, color: '#f4f4f5', fontFamily: '"Prism Card", "Prism Card Thai"', position: 'relative' }}>
      <div style={{ position: 'absolute', top: 0, left: 0, right: 0, height: 10, display: 'flex', backgroundImage: spectrum }} />
      <div style={{ display: 'flex', alignItems: 'center', padding: '0 64px', gap: 48, width: '100%' }}>
        <div style={{ display: 'flex', padding: 8, borderRadius: 200, backgroundImage: spectrum }}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={card.avatar} width={208} height={208} style={{ borderRadius: 200, border: '8px solid #0b0b14' }} alt="" />
        </div>
        <div style={{ display: 'flex', flexDirection: 'column', flex: 1, minWidth: 0 }}>
          <div style={{ display: 'flex', fontSize: 26, letterSpacing: 8, color: '#a5b4fc', fontWeight: 700 }}>{welcome ? 'WELCOME' : 'GOODBYE'}</div>
          <div style={{ display: 'block', fontSize: size, fontWeight: 700, lineHeight: 1.2, marginTop: 6, overflow: 'hidden', whiteSpace: 'nowrap', textOverflow: 'ellipsis' }}>{card.username}</div>
          <div style={{ display: 'block', fontSize: 28, color: '#cbd5e1', marginTop: 14, overflow: 'hidden', whiteSpace: 'nowrap', textOverflow: 'ellipsis' }}>
            {welcome ? `Member #${card.count.toLocaleString('en')} · ${card.server}` : `${card.server} · ${card.count.toLocaleString('en')} members`}
          </div>
        </div>
      </div>
    </div>,
    { width: 1100, height: 380, fonts: await loadFonts(), emoji: 'twemoji' },
  )
  // The URL is signed and its content never changes, so Discord's media proxy may cache it.
  image.headers.set('Cache-Control', 'public, max-age=31536000, immutable')
  return image
}

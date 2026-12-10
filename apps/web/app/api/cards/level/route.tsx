import { readFile } from 'node:fs/promises'
import { join } from 'node:path'
import { ImageResponse } from 'next/og'
import type { NextRequest } from 'next/server'
import { backgroundData, readLevelImage } from '@/lib/community/level-image'
import { levelTheme } from '@/lib/community/level-themes'
import { maxLevel, xpForLevel } from '@/lib/community/levels'

export const runtime = 'nodejs'

const fontDirectory = join(process.cwd(), 'node_modules/@fontsource/ibm-plex-sans-thai/files')
let fonts: Promise<{ name: string; data: Buffer; weight: 400 | 700; style: 'normal' }[]> | undefined
const loadFonts = () => fonts ??= Promise.all(([['latin', 400], ['latin', 700], ['thai', 400], ['thai', 700]] as const).map(async ([subset, weight]) => ({
  name: subset === 'thai' ? 'Prism Card Thai' : 'Prism Card', weight, style: 'normal' as const,
  data: await readFile(join(fontDirectory, `ibm-plex-sans-thai-${subset}-${weight}-normal.woff`)),
})))

// Renders a signed level-up picture. Unsigned or altered URLs get 404 and nothing is rendered.
export async function GET(request: NextRequest) {
  const secret = process.env.DASHBOARD_SESSION_SECRET
  const card = secret ? readLevelImage(request.nextUrl.searchParams, secret) : null
  if (!card) return new Response('Not found', { status: 404, headers: { 'Cache-Control': 'no-store' } })
  const theme = levelTheme(card.theme)
  const background = card.background ? await backgroundData(card.background) : null
  const from = xpForLevel(card.level), to = xpForLevel(card.level + 1)
  const top = card.level >= maxLevel
  const progress = top ? 1 : Math.max(0, Math.min(1, (card.xp - from) / Math.max(1, to - from)))
  const length = [...card.name].length
  const size = length > 24 ? 46 : length > 16 ? 56 : 68
  const image = new ImageResponse(
    <div style={{ display: 'flex', width: '100%', height: '100%', backgroundColor: theme.from, backgroundImage: `linear-gradient(120deg, ${theme.from} 30%, ${theme.to})`, color: '#f4f4f5', fontFamily: '"Prism Card", "Prism Card Thai"', position: 'relative' }}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      {background && <img src={background} width={1100} height={380} style={{ position: 'absolute', top: 0, left: 0, objectFit: 'cover' }} alt="" />}
      {background && <div style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, display: 'flex', backgroundImage: 'linear-gradient(90deg, rgba(0,0,0,0.78) 35%, rgba(0,0,0,0.35))' }} />}
      <div style={{ position: 'absolute', top: 0, left: 0, width: 520, height: 380, display: 'flex', backgroundImage: `radial-gradient(circle at 25% 50%, ${card.color}55 0%, ${card.color}00 60%)` }} />
      <div style={{ display: 'flex', alignItems: 'center', padding: '0 60px', gap: 48, width: '100%' }}>
        <div style={{ display: 'flex', padding: 8, borderRadius: 200, backgroundImage: theme.bar }}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={card.avatar} width={200} height={200} style={{ borderRadius: 200, border: `8px solid ${theme.from}` }} alt="" />
        </div>
        <div style={{ display: 'flex', flexDirection: 'column', flex: 1, minWidth: 0 }}>
          <div style={{ display: 'flex', fontSize: 26, letterSpacing: 8, color: card.color, fontWeight: 700 }}>LEVEL UP</div>
          <div style={{ display: 'block', fontSize: size, fontWeight: 700, lineHeight: 1.2, marginTop: 4, overflow: 'hidden', whiteSpace: 'nowrap', textOverflow: 'ellipsis' }}>{card.name}</div>
          <div style={{ display: 'flex', alignItems: 'baseline', gap: 14, marginTop: 8 }}>
            <span style={{ fontSize: 30, color: '#a1a1aa' }}>เลเวล {card.level - 1}</span>
            <span style={{ fontSize: 30, color: '#a1a1aa' }}>→</span>
            <span style={{ fontSize: 44, fontWeight: 700, color: card.color }}>เลเวล {card.level}</span>
          </div>
          <div style={{ display: 'flex', marginTop: 22, height: 22, borderRadius: 22, backgroundColor: 'rgba(255,255,255,0.12)', overflow: 'hidden' }}>
            <div style={{ display: 'flex', width: `${Math.max(4, Math.round(progress * 100))}%`, height: '100%', borderRadius: 22, backgroundImage: theme.bar }} />
          </div>
          <div style={{ display: 'flex', justifyContent: 'space-between', marginTop: 10, fontSize: 22, color: '#cbd5e1' }}>
            <span>{top ? 'เลเวลสูงสุดแล้ว' : `${card.xp.toLocaleString('en')} / ${to.toLocaleString('en')} XP`}</span>
            <div style={{ display: 'flex', alignItems: 'center', gap: 10, maxWidth: 400 }}>
              <div style={{ display: 'flex', width: 12, height: 12, borderRadius: 12, backgroundColor: card.color }} />
              <span style={{ display: 'block', maxWidth: 380, overflow: 'hidden', whiteSpace: 'nowrap', textOverflow: 'ellipsis' }}>{card.server}</span>
            </div>
          </div>
        </div>
      </div>
    </div>,
    { width: 1100, height: 380, fonts: await loadFonts(), emoji: 'twemoji' },
  )
  image.headers.set('Cache-Control', 'public, max-age=31536000, immutable')
  return image
}

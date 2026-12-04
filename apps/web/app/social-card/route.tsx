import { readFile } from 'node:fs/promises'
import { join } from 'node:path'
import { ImageResponse } from 'next/og'

export const dynamic = 'force-static'

const modules = [
  { name: 'Moderation', description: 'Set rules and review activity', color: '#c4b5fd' },
  { name: 'Roles & onboarding', description: 'Welcome members and assign roles', color: '#7dd3fc' },
  { name: 'Live alerts & tickets', description: 'Send updates and organize support', color: '#86efce' },
]

export async function GET() {
  const mark = await readFile(join(process.cwd(), 'public', 'apple-touch-icon.png'))
  const logo = 'data:image/png;base64,' + mark.toString('base64')

  return new ImageResponse(
    <div style={{
      display: 'flex', position: 'relative', width: '100%', height: '100%', alignItems: 'center',
      background: 'linear-gradient(118deg, #090b15 20%, #171536 63%, #2d235a 100%)', color: '#fafaff', padding: 64,
    }}>
      <div style={{
        position: 'absolute', display: 'flex', top: -230, left: 692, width: 715, height: 715,
        borderRadius: 400, background: 'radial-gradient(circle, #7556be 0%, #433775 35%, transparent 71%)', opacity: 0.55,
      }} />
      <div style={{ display: 'flex', width: '100%', justifyContent: 'space-between', alignItems: 'center' }}>
        <div style={{ display: 'flex', flexDirection: 'column', width: 560 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 16, fontSize: 37, fontWeight: 700, letterSpacing: -1 }}>
            {/* eslint-disable-next-line @next/next/no-img-element -- ImageResponse requires a plain image */}
            <img src={logo} width={62} height={62} alt="" style={{ borderRadius: 15 }} />
            Prism
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', fontSize: 70, fontWeight: 700, lineHeight: 1.04, letterSpacing: -3, marginTop: 42 }}>
            <span>Manage your</span>
            <span style={{ color: '#c4b5fd' }}>Discord server.</span>
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', color: '#cbd1e5', fontSize: 24, lineHeight: 1.4, marginTop: 26 }}>
            <span>Moderation, alerts, roles and support</span>
            <span>from your web dashboard.</span>
          </div>
        </div>
        <div style={{
          display: 'flex', flexDirection: 'column', width: 455, padding: 24, gap: 12,
          background: '#14152beF', border: '1px solid #8174bc', borderRadius: 28,
          boxShadow: '0 20px 65px #08091c',
        }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 22, fontWeight: 700, padding: '1px 3px 8px' }}>
            <span style={{ display: 'flex', width: 9, height: 9, borderRadius: 8, background: '#a78bfa' }} />
            Dashboard
          </div>
          {modules.map(({ name, description, color }) => (
            <div key={name} style={{
              display: 'flex', alignItems: 'center', gap: 16, padding: '15px 16px', borderRadius: 14,
              background: '#222441', border: '1px solid #37395e',
            }}>
              <div style={{ display: 'flex', width: 5, height: 38, borderRadius: 4, background: color }} />
              <div style={{ display: 'flex', flexDirection: 'column', gap: 3 }}>
                <span style={{ fontSize: 23, fontWeight: 700, color }}>{name}</span>
                <span style={{ fontSize: 17, color: '#cbd1e5' }}>{description}</span>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>,
    { width: 1200, height: 630 },
  )
}
